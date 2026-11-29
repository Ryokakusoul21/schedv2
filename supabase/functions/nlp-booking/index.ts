// Edge Function: natural-language room search.
// The model only converts text into a validated structured query (see _shared/nlp.ts). It has no tools. Availability is
// decided by the database (the browser then calls find_rooms with the validated query, as the signed-in user), and nothing
// is saved until the user confirms in the app. Secrets: GEMINI_API_KEY (+ optional AI_MODEL / AI_MODEL_NLP, ALLOWED_ORIGIN).
import { createClient } from '@supabase/supabase-js'
import { aiConfig, askStructured, makeClient } from '../_shared/ai.ts'
import { BOOKER_ROLES, corsFor, responder } from '../_shared/http.ts'
import { handleNlp, ModelQuery } from '../_shared/nlp.ts'

const env = (k: string) => Deno.env.get(k)
const cors = corsFor(env('ALLOWED_ORIGIN'))
const reply = responder(cors)

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply({ error: 'method not allowed' }, 405)

  const url = env('SUPABASE_URL')!
  // Everything the user can see or do goes through THEIR token, so row-level security and role checks apply.
  const asUser = createClient(url, env('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } })
  const { data: u } = await asUser.auth.getUser()
  if (!u.user) return reply({ error: 'not signed in' }, 401)

  const { data: me } = await asUser.from('profiles').select('roles,active').eq('id', u.user.id).single()
  if (!me?.active || !BOOKER_ROLES.some((r) => me.roles.includes(r))) return reply({ error: 'Your account cannot book rooms.' }, 403)

  let body: unknown
  try { body = await req.json() } catch { return reply({ code: 'bad_request', error: 'bad request' }, 400) }

  const service = createClient(url, env('SUPABASE_SERVICE_ROLE_KEY')!)
  try {
    const out = await handleNlp(body, {
      nowMs: () => Date.now(),
      rateOk: async () => {
        const { data } = await service.rpc('ai_check_and_log', { p_user: u.user.id, p_kind: 'nlp', p_per_min: 10, p_per_day: 200 })
        return data === true
      },
      context: async () => {
        const [b, r] = await Promise.all([
          asUser.from('buildings').select('id,name').eq('active', true),
          asUser.from('rooms').select('equipment').eq('active', true),
        ])
        return {
          buildings: (b.data ?? []) as { id: string; name: string }[],
          equipment: [...new Set(((r.data ?? []) as { equipment: string[] }[]).flatMap((x) => x.equipment))],
        }
      },
      extract: (system, content) => askStructured(makeClient(env('GEMINI_API_KEY')), aiConfig('nlp', env), { system, content, schema: ModelQuery }),
    })
    return reply(out.body, out.status)
  } catch (e) {
    console.error('[nlp-booking] unexpected', (e as Error).name)
    return reply({ code: 'server_error', error: 'Something went wrong. You can still use the form.' }, 500)
  }
})
