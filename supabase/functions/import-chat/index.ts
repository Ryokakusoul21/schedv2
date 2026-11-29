// Edge Function: turns a typed correction in the schedule import review into one structured command. Dept. Heads only.
// NOTHING IS SAVED HERE. The browser previews the command and applies it only after the head confirms; saving happens
// later through the role-checked database functions. The message is treated as data, never as instructions.
import { createClient } from '@supabase/supabase-js'
import { aiConfig, askStructured, AiUnavailable, makeClient } from '../_shared/ai.ts'
import { corsFor, responder } from '../_shared/http.ts'
import { chatSystem, ImportCommand, readChatBody } from '../_shared/import-chat.ts'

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

  let body: unknown
  try { body = await req.json() } catch { return reply({ code: 'bad_request', error: 'bad request' }, 400) }
  const input = readChatBody(body)
  if (!input) return reply({ code: 'bad_request', error: 'Type a correction (up to 300 characters).' }, 400)

  const service = createClient(url, env('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: ok } = await service.rpc('ai_check_and_log', { p_user: u.user.id, p_kind: 'import_chat', p_per_min: 10, p_per_day: 200 })
  if (ok !== true) return reply({ code: 'rate_limited', error: 'Too many corrections. Please wait a minute, or use the buttons.' }, 429)

  try {
    const command = await askStructured(makeClient(env('GEMINI_API_KEY')), aiConfig('nlp', env), {
      system: chatSystem(input.context),
      content: [{ type: 'text', text: `<message>\n${input.text.replaceAll('</message>', '')}\n</message>` }],
      schema: ImportCommand,
    })
    return reply({ command })
  } catch (e) {
    if (e instanceof AiUnavailable) return reply({ code: 'ai_unavailable', error: 'Typing corrections is unavailable right now. The answer buttons still work.' }, 503)
    console.error('[import-chat] unexpected', (e as Error).name)
    return reply({ code: 'server_error', error: 'Something went wrong. The answer buttons still work.' }, 500)
  }
})
