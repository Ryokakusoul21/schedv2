// Edge Function: an admin issues a new TEMPORARY password for someone who forgot theirs (there is no self-service reset screen).
// The person must choose their own password at next sign-in. It is emailed to them when mail is configured, and returned once; never stored or logged.
import { createClient } from '@supabase/supabase-js'
import { handleResetPassword } from '../_shared/credentials.ts'
import { isActiveAdmin } from '../_shared/guard.ts'
import { corsFor, responder } from '../_shared/http.ts'
import { sendTrackedTemporaryPassword } from '../_shared/mail.ts'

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
  const service = createClient(url, env('SUPABASE_SERVICE_ROLE_KEY')!)

  let body: unknown
  try { body = await req.json() } catch { return reply({ code: 'bad_request', error: 'bad request' }, 400) }

  try {
    const out = await handleResetPassword(body, {
      caller: { id: u.user.id },
      callerIsAdmin: () => isActiveAdmin(service, u.user.id),
      getTarget: async (id) => { const { data } = await service.from('profiles').select('id,full_name').eq('id', id).maybeSingle(); return data },
      setPassword: async (id, password) => { const { error } = await service.auth.admin.updateUserById(id, { password }); if (error) throw error },
      setMustChange: async (id, value) => { const { error } = await service.from('profiles').update({ must_change_password: value }).eq('id', id); if (error) throw error },
      logEvent: async (action, targetId) => { await service.from('audit_log').insert({ actor_id: u.user.id, action, entity: 'profile', entity_id: targetId, detail: {} }) },
    })
    if (out.status === 200) {
      const r = out.body as { temporary_password: string; name: string }
      const id = (body as { user_id?: string }).user_id
      const { data: target } = id ? await service.auth.admin.getUserById(id) : { data: { user: null } }
      const email = target?.user?.email
      // Still returned to the admin as a fallback in case the email never arrives.
      const mail = email ? await sendTrackedTemporaryPassword(env, { email, name: r.name }, r.temporary_password, 'reset') : { status: 'declined' as const, provider: 'none' as const, providerEmailId: null }
      if (id) {
        const { data: profile } = await service.from('profiles').select('department_id').eq('id', id).maybeSingle()
        await service.from('account_email_deliveries').insert({ profile_id: id, department_id: profile?.department_id ?? null, status: mail.status, provider: mail.provider, provider_email_id: mail.providerEmailId })
        await service.from('profiles').update({ email_status: mail.status }).eq('id', id)
      }
      const emailed = mail.status !== 'declined'
      return reply({ ...r, emailed, email_status: mail.status, email: emailed ? email : undefined }, 200)
    }
    return reply(out.body, out.status)
  } catch (e) {
    console.error('[reset-user-password] unexpected', (e as Error).name)
    return reply({ code: 'server_error', error: 'Something went wrong. Please try again.' }, 500)
  }
})
