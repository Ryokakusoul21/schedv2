// Edge Function: QR walk-in. Runs server-side (Deno).
// 1) authenticate the caller from their JWT  2) verify physical presence  3) call walk_in() as service role.
// Presence fails CLOSED: if neither check is configured, nobody can walk in.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

/** Great-circle distance in metres. */
function metres(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6371000, rad = (d: number) => (d * Math.PI) / 180
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

function onSchoolNetwork(req: Request): boolean {
  const prefixes = (Deno.env.get('SCHOOL_IP_PREFIXES') ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim()
  return !!ip && prefixes.some((p) => ip.startsWith(p))
}

function onCampus(lat?: number, lng?: number, accuracy?: number): boolean {
  const cLat = Number(Deno.env.get('SCHOOL_LAT')), cLng = Number(Deno.env.get('SCHOOL_LNG'))
  const radius = Number(Deno.env.get('SCHOOL_RADIUS_M') ?? 150)
  if (!Number.isFinite(cLat) || !Number.isFinite(cLng) || typeof lat !== 'number' || typeof lng !== 'number') return false
  if (typeof accuracy === 'number' && accuracy > 150) return false // too imprecise to trust
  return metres(lat, lng, cLat, cLng) <= radius
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405)

  const url = Deno.env.get('SUPABASE_URL')!
  const authed = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  const { data: u } = await authed.auth.getUser()
  if (!u.user) return json({ error: 'not signed in' }, 401)

  let body: { code?: string; token?: string | null; minutes?: number; lat?: number; lng?: number; accuracy?: number }
  try { body = await req.json() } catch { return json({ error: 'bad request' }, 400) }
  if (typeof body.code !== 'string' || body.code.length > 40) return json({ error: 'bad request' }, 400)

  if (!onSchoolNetwork(req) && !onCampus(body.lat, body.lng, body.accuracy)) {
    return json({ error: 'We could not confirm you are on campus. Connect to school Wi-Fi or allow location.' }, 403)
  }

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data, error } = await admin.rpc('walk_in', {
    p_user: u.user.id,
    p_code: body.code,
    p_token: body.token ?? null,
    p_minutes: Math.min(Math.max(Number(body.minutes) || 60, 5), 120),
  })
  if (error) return json({ error: error.message.replace(/^(forbidden|conflict): /, '') }, error.message.startsWith('forbidden') ? 403 : 409)
  return json({ booking: data })
})
