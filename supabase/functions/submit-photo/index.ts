// Edge Function: post-use cleanliness photo.
// Order matters for privacy and fairness:
//   1. authenticate + check the booking is the caller's, checked-in and recently ended (database function, as the user)
//   2. validate the image (real JPEG, sane dimensions) BEFORE decoding it
//   3. AI first-pass compares it with the room's reference photo. It also locates faces.
//   4. faces are pixelated (or the whole image if people are visible but unlocated) and the file is re-encoded,
//      which strips EXIF/GPS metadata. Only the anonymised copy is stored.
//   5. the result is recorded; flags and "unclear" go to a PERSON (owning head, or registrar for shared rooms).
// The AI never decides: it can only say clean / needs attention / unclear, and doubt always becomes "unclear".
// If the AI is unavailable the photo is NOT stored (we could not blur faces): the user retries within the 6-hour window.
import { createClient } from '@supabase/supabase-js'
import { aiConfig, askStructured, AiUnavailable, makeClient } from '../_shared/ai.ts'
import { anonymizeJpeg } from '../_shared/blur.ts'
import { corsFor, friendly, responder } from '../_shared/http.ts'
import { decodeBase64, sniffScheduleFile } from '../_shared/schedule-ai.ts'
import { finalizeAssessment, isJpeg, MAX_PHOTO_BYTES, PHOTO_SYSTEM, PhotoAssessment, photoSizeOk, PhotoRequest, retentionDays, toBase64 } from '../_shared/photo.ts'

const env = (k: string) => Deno.env.get(k)
const cors = corsFor(env('ALLOWED_ORIGIN'))
const reply = responder(cors)

const MESSAGE = {
  clean: 'Thanks! The room looks tidy.',
  needs_attention: 'Thanks. This was flagged for a quick review by the room’s owner. If you think it’s wrong, you can contest it from My Bookings.',
  unclear: 'Thanks. A person will take a look at your photo.',
} as const

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply({ error: 'method not allowed' }, 405)

  const url = env('SUPABASE_URL')!
  const asUser = createClient(url, env('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } })
  const { data: u } = await asUser.auth.getUser()
  if (!u.user) return reply({ error: 'not signed in' }, 401)

  let raw: unknown
  try { raw = await req.json() } catch { return reply({ code: 'bad_request', error: 'bad request' }, 400) }
  const parsedReq = PhotoRequest.safeParse(raw)
  if (!parsedReq.success) return reply({ code: 'bad_request', error: 'bad request' }, 400)
  const { booking_id, image } = parsedReq.data

  // 1. eligibility (owner, checked in, ended recently, no photo yet) - enforced by the database as the user
  const { data: elig, error: eligErr } = await asUser.rpc('photo_eligibility', { p_booking: booking_id })
  if (eligErr) return reply({ code: 'not_eligible', error: friendly(eligErr.message) }, 409)
  const room = elig as { room_id: string; room_name: string; reference_path: string | null }

  // 2. validate the file before touching a decoder
  const bytes = decodeBase64(image, MAX_PHOTO_BYTES)
  if (!bytes || !isJpeg(bytes) || !photoSizeOk(bytes)) return reply({ code: 'bad_image', error: 'That photo could not be used. Please retake it with the camera.' }, 400)

  const service = createClient(url, env('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: ok } = await service.rpc('ai_check_and_log', { p_user: u.user.id, p_kind: 'photo', p_per_min: 4, p_per_day: 30 })
  if (ok !== true) return reply({ code: 'rate_limited', error: 'Too many attempts. Please wait a minute and try again.' }, 429)

  // 3. AI first pass
  const content: Record<string, unknown>[] = []
  if (room.reference_path) {
    const { data: ref } = await service.storage.from('room-reference').download(room.reference_path)
    if (ref) {
      const refBytes = new Uint8Array(await ref.arrayBuffer())
      const kind = sniffScheduleFile(refBytes)
      if (kind?.kind === 'image' && refBytes.length <= MAX_PHOTO_BYTES) {
        content.push({ type: 'text', text: 'Reference photo of this room in its normal tidy state:' }, { type: 'image', source: { type: 'base64', media_type: kind.media_type, data: toBase64(refBytes) } })
      }
    }
  }
  content.push(
    { type: 'text', text: content.length ? 'New photo taken right after the booking ended:' : 'No reference photo is available for this room. New photo taken right after the booking ended:' },
    { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } },
    { type: 'text', text: 'Assess the new photo.' },
  )

  let assessment
  try {
    assessment = await askStructured(makeClient(env('GEMINI_API_KEY')), aiConfig('vision', env, { effort: 'medium', maxTokens: 2000, timeoutMs: 60_000 }), { system: PHOTO_SYSTEM, content, schema: PhotoAssessment })
  } catch (e) {
    if (e instanceof AiUnavailable) return reply({ code: 'ai_unavailable', error: 'The photo check is unavailable right now. Nothing was saved. Please try again in a few minutes.' }, 503)
    console.error('[submit-photo] unexpected', (e as Error).name)
    return reply({ code: 'server_error', error: 'Something went wrong. Please try again.' }, 500)
  }
  const final = finalizeAssessment(assessment)

  // 4. anonymise + re-encode (strips metadata); only this copy is ever stored
  let safe
  try { safe = await anonymizeJpeg(bytes, final.boxes, final.wholeImage) } catch {
    return reply({ code: 'bad_image', error: 'That photo could not be processed. Please retake it.' }, 400)
  }
  const path = `${room.room_id}/${booking_id}.jpg`
  const up = await service.storage.from('room-photos').upload(path, safe.bytes, { contentType: 'image/jpeg', upsert: false })
  if (up.error) return reply({ code: 'server_error', error: 'Could not save the photo. Please try again.' }, 500)

  // 5. record + route to a human where needed
  const { data: row, error: recErr } = await service.rpc('record_photo', {
    p_user: u.user.id, p_booking: booking_id, p_path: path, p_ai: final.result, p_notes: final.notes,
    p_blurred: final.boxes.length > 0 || final.wholeImage, p_days: retentionDays(env('PHOTO_RETENTION_DAYS')),
  })
  if (recErr) {
    await service.storage.from('room-photos').remove([path]) // do not leave an orphaned file behind
    return reply({ code: 'not_eligible', error: friendly(recErr.message) }, 409)
  }
  return reply({ photo_id: (row as { id: string }).id, result: final.result, message: MESSAGE[final.result] })
})
