// Edge Function: a signed-in person changes their OWN password. Used for the forced change after an admin-issued temporary
// password, and voluntarily later. It requires the current password (a stolen session alone cannot take over an account),
// enforces the password rules, and is the ONLY thing that clears the "must change password" flag.
import { createClient } from '@supabase/supabase-js'
import { handleChangePassword } from '../_shared/credentials.ts'
import { bearerOf } from '../_shared/guard.ts'
import { corsFor, responder } from '../_shared/http.ts'

const env = (k: string) => Deno.env.get(k)
const cors = corsFor(env('ALLOWED_ORIGIN'))
const reply = responder(cors)

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply({ error: 'method not allowed' }, 405)

  const url = env('SUPABASE_URL')!
  const anon = env('SUPABASE_ANON_KEY')!
  const asUser = createClient(url, anon, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } })
  const { data: u } = await asUser.auth.getUser()
  if (!u.user || !u.user.email) return reply({ error: 'not signed in' }, 401)
  const service = createClient(url, env('SUPABASE_SERVICE_ROLE_KEY')!)
  const user = { id: u.user.id, email: u.user.email }

  let body: unknown
  try { body = await req.json() } catch { return reply({ code: 'bad_request', error: 'bad request' }, 400) }

  try {
    const out = await handleChangePassword(body, {
      user,
      // Guessing the current password is throttled here, on top of Supabase Auth's own sign-in rate limits.
      rateOk: async () => { const { data } = await service.rpc('ai_check_and_log', { p_user: user.id, p_kind: 'password', p_per_min: 5, p_per_day: 40 }); return data === true },
      // A throw-away client, so checking the password never replaces anyone's session.
      verifyPassword: async (email, password) => {
        const probe = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
        const { error } = await probe.auth.signInWithPassword({ email, password })
        return !error
      },
      tempExpired: async (id) => { const { data } = await service.from('profiles').select('temp_password_expires_at').eq('id', id).maybeSingle(); return !!data?.temp_password_expires_at && new Date(data.temp_password_expires_at).getTime() < Date.now() },
      setPassword: async (id, password) => { const { error } = await service.auth.admin.updateUserById(id, { password }); if (error) throw error },
      clearMustChange: async (id) => { const { error } = await service.from('profiles').update({ must_change_password: false, temp_password_expires_at: null }).eq('id', id); if (error) throw error },
      logEvent: async (action) => { await service.from('audit_log').insert({ actor_id: user.id, action, entity: 'profile', entity_id: user.id, detail: {} }) },
    })
    if (out.status === 200) {
      await service.auth.admin.signOut(bearerOf(req), 'others').catch(() => undefined) // best effort: end other sessions
    }
    return reply(out.body, out.status)
  } catch (e) {
    console.error('[change-password] unexpected', (e as Error).name)
    return reply({ code: 'server_error', error: 'Something went wrong. Please try again.' }, 500)
  }
})
