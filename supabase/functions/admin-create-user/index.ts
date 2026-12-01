// Edge Function: an admin creates an account with a GENERATED TEMPORARY password, emailed to the person when mail is configured.
// The person must replace it at first sign-in; until then the database refuses them (see migration 0008).
// The temporary password is returned ONCE, in this response, and is never stored or logged.
import { createClient } from '@supabase/supabase-js'
import { handleCreateUser } from '../_shared/credentials.ts'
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
    const out = await handleCreateUser(body, {
      callerIsAdmin: () => isActiveAdmin(service, u.user.id),
      createAuthUser: async (email, password) => {
        const { data, error } = await service.auth.admin.createUser({ email, password, email_confirm: true })
        if (error || !data.user) return { error: /already|registered|exists/i.test(error?.message ?? '') ? 'exists' : 'failed' }
        return { id: data.user.id }
      },
      // Written AS the admin, so row-level security applies and the audit log names who created the account.
      insertProfile: async (row) => { const { error } = await asUser.from('profiles').insert(row); return error ? { error: error.message } : {} },
      deleteAuthUser: async (id) => { await service.auth.admin.deleteUser(id) },
    })
    if (out.status === 200 && body && typeof body === 'object') {
      const b = body as { email?: string; full_name?: string; department_id?: string | null }
      const created = out.body as { id?: string; temporary_password?: string }
      const pw = created.temporary_password
      // Still returned to the admin as a fallback in case the email never arrives.
      const mail = pw && b.email ? await sendTrackedTemporaryPassword(env, { email: b.email.trim().toLowerCase(), name: (b.full_name ?? '').trim() }, pw, 'new') : { status: 'declined' as const, provider: 'none' as const, providerEmailId: null }
      if (created.id) {
        await service.from('account_email_deliveries').insert({ profile_id: created.id, department_id: b.department_id ?? null, status: mail.status, provider: mail.provider, provider_email_id: mail.providerEmailId })
        await service.from('profiles').update({ email_status: mail.status }).eq('id', created.id)
      }
      return reply({ ...(out.body as object), emailed: mail.status !== 'declined', email_status: mail.status }, 200)
    }
    return reply(out.body, out.status)
  } catch (e) {
    console.error('[admin-create-user] unexpected', (e as Error).name)
    return reply({ code: 'server_error', error: 'Something went wrong. Please try again.' }, 500)
  }
})
