import { createClient } from '@supabase/supabase-js'
import { handleRecoverPassword } from '../_shared/credentials.ts'
import { bearerOf } from '../_shared/guard.ts'
import { corsFor, responder } from '../_shared/http.ts'
import { notifyChanged } from '../_shared/password-notice.ts'

const env = (k: string) => Deno.env.get(k)
const cors = corsFor(env('ALLOWED_ORIGIN'))
const reply = responder(cors)

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply({ error: 'method not allowed' }, 405)

  const url = env('SUPABASE_URL')!
  const anon = env('SUPABASE_ANON_KEY')!
  const asUser = createClient(url, anon, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } })
  const [{ data: authUser }, { data: claims }] = await Promise.all([asUser.auth.getUser(), asUser.auth.getClaims()])
  if (!authUser.user?.email || !authUser.user.id) return reply({ error: 'not signed in' }, 401)
  const methods = (claims?.claims?.amr as { method?: string }[] | undefined) ?? []
  if (!methods.some((item) => item.method === 'recovery')) return reply({ code: 'recovery_required', error: 'Open the password reset link from your email and try again.' }, 403)

  const service = createClient(url, env('SUPABASE_SERVICE_ROLE_KEY')!)
  let body: unknown
  try { body = await req.json() } catch { return reply({ code: 'bad_request', error: 'bad request' }, 400) }

  try {
    const user = { id: authUser.user.id, email: authUser.user.email }
    const out = await handleRecoverPassword(body, {
      user,
      rateOk: async () => { const { data } = await service.rpc('ai_check_and_log', { p_user: user.id, p_kind: 'password', p_per_min: 5, p_per_day: 40 }); return data === true },
      setPassword: async (id, password) => { const { error } = await service.auth.admin.updateUserById(id, { password }); if (error) throw error },
      clearMustChange: async (id) => { const { error } = await service.from('profiles').update({ must_change_password: false }).eq('id', id); if (error) throw error },
      logEvent: async (action) => { await service.from('audit_log').insert({ actor_id: user.id, action, entity: 'profile', entity_id: user.id, detail: {} }) },
    })
    if (out.status === 200) {
      await service.auth.admin.signOut(bearerOf(req), 'others').catch(() => undefined)
      await notifyChanged(service, env, user)
    }
    return reply(out.body, out.status)
  } catch (e) {
    console.error('[recover-password] unexpected', (e as Error).name)
    return reply({ code: 'server_error', error: 'Something went wrong. Please try again.' }, 500)
  }
})
