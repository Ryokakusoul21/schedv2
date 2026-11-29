// Edge Function: read a class schedule from a PDF or photo, refusing files that are not schedules. Dept. Heads only.
// NOTHING IS SAVED HERE. The result is a draft that the head must inspect and edit in the preview; rows are staged and
// reserved only by later, separate, role-checked database calls. The file is treated as data, never as instructions.
import { createClient } from '@supabase/supabase-js'
import { aiConfig, askStructured, AiUnavailable, makeClient } from '../_shared/ai.ts'
import { corsFor, responder } from '../_shared/http.ts'
import { decodeBase64, MAX_SCHEDULE_BYTES, ParsedSchedule, rowsFromParsed, SCHEDULE_SYSTEM, sniffScheduleFile } from '../_shared/schedule-ai.ts'

const env = (k: string) => Deno.env.get(k)
const cors = corsFor(env('ALLOWED_ORIGIN'))
const reply = responder(cors)

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply({ error: 'method not allowed' }, 405)

  const url = env('SUPABASE_URL')!
  const asUser = createClient(url, env('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } })
  const { data: u } = await asUser.auth.getUser()
  if (!u.user) return reply({ error: 'not signed in' }, 401)
  const { data: me } = await asUser.from('profiles').select('roles,active').eq('id', u.user.id).single()
  if (!me?.active || !me.roles.includes('dept_head')) return reply({ error: 'Only department heads can import schedules.' }, 403)

  let body: { data?: unknown }
  try { body = await req.json() } catch { return reply({ code: 'bad_request', error: 'bad request' }, 400) }
  // Schedules arrive only as a PDF or a photo, base64 encoded (spreadsheets and manual entry were removed 2026-11-27).
  const bytes = decodeBase64(body.data, MAX_SCHEDULE_BYTES)
  if (!bytes) return reply({ code: 'bad_file', error: 'The file is empty, too large (8 MB max) or damaged.' }, 400)
  const kind = sniffScheduleFile(bytes)
  if (!kind) return reply({ code: 'bad_file', error: 'Upload a PDF or a photo of the schedule.' }, 400)

  const service = createClient(url, env('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: ok } = await service.rpc('ai_check_and_log', { p_user: u.user.id, p_kind: 'schedule', p_per_min: 5, p_per_day: 40 })
  if (ok !== true) return reply({ code: 'rate_limited', error: 'Too many uploads. Please wait a minute and try again.' }, 429)

  const { data: rooms } = await asUser.from('rooms').select('id,name,code,short_code').eq('active', true)

  try {
    const b64 = body.data as string
    const doc = kind.kind === 'pdf'
        ? { type: 'document', source: { type: 'base64', media_type: kind.media_type, data: b64 } }
        : { type: 'image', source: { type: 'base64', media_type: kind.media_type, data: b64 } }
    const parsed = await askStructured(makeClient(env('GEMINI_API_KEY')), aiConfig('vision', env, { effort: 'medium', maxTokens: 16000, timeoutMs: 110_000 }), {
      system: SCHEDULE_SYSTEM,
      content: [doc, { type: 'text', text: 'Return every class meeting in this schedule.' }],
      schema: ParsedSchedule,
    })
    // A photo of something else stops here; nothing from it reaches the preview.
    if (!parsed.is_schedule) return reply({ code: 'not_schedule', error: 'This file is not a class schedule. Upload a photo or PDF of the schedule.' }, 422)
    const out = rowsFromParsed(parsed, rooms ?? [])
    return reply({ rows: out.rows, notes: out.notes })
  } catch (e) {
    if (e instanceof AiUnavailable) return reply({ code: 'ai_unavailable', error: 'Reading the file is unavailable right now. Please try again in a few minutes.' }, 503)
    console.error('[parse-schedule] unexpected', (e as Error).name)
    return reply({ code: 'server_error', error: 'Something went wrong while reading the file.' }, 500)
  }
})
