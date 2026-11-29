// Edge Function: an admin activates or deactivates an account. Deactivating also BLOCKS THE LOGIN in Supabase Auth, so the person
// cannot get a new session; until now it only hid the app's screens. The profile change is made AS the admin (row-level security,
// the "last admin" guard and the audit log all apply); only the login block uses elevated rights.
import { createClient } from '@supabase/supabase-js'
import { handleSetActive } from '../_shared/credentials.ts'
import { isActiveAdmin, plain } from '../_shared/guard.ts'
import { corsFor, responder } from '../_shared/http.ts'

const env = (k: string) => Deno.env.get(k)
const cors = corsFor(env('ALLOWED_ORIGIN'))
const reply = responder(cors)
const BLOCK_FOR = '876000h' // about 100 years: effectively "until an admin reactivates the account"

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply({ error: 'method not allowed' }, 405)

  const url = env('SUPABASE_URL')!
  const asUser = createClient(url, env('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } })
  const { data: u } = await asUser.auth.getUser()
  if (!u.user) return reply({ error: 'not signed in' }, 401)
  const service = createClient(url, env('SUPABASE_SERVICE_ROLE_KEY')!)

  let body: unknown
  try { body = await req.json() } catch { return reply({ code: 'bad_request', error: 'bad request' }, 400) }

  try {
    const out = await handleSetActive(body, {
      caller: { id: u.user.id },
      callerIsAdmin: () => isActiveAdmin(service, u.user.id),
      updateActiveAsCaller: async (id, active) => {
        const { data, error } = await asUser.from('profiles').update({ active }).eq('id', id).select('id')
        if (error) return { error: plain(error.message) }
        return data && data.length ? {} : { error: 'That user does not exist.' }
      },
      setBanned: async (id, banned) => {
        const { error } = await service.auth.admin.updateUserById(id, { ban_duration: banned ? BLOCK_FOR : 'none' })
        return error ? { error: error.message } : {}
      },
    })
    return reply(out.body, out.status)
  } catch (e) {
    console.error('[set-user-active] unexpected', (e as Error).name)
    return reply({ code: 'server_error', error: 'Something went wrong. Please try again.' }, 500)
  }
})
