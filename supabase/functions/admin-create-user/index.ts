// Edge Function: an admin creates an account with a GENERATED TEMPORARY password, emailed to the person when mail is configured.
// The person must replace it at first sign-in; until then the database refuses them (see migration 0008).
// The temporary password is returned ONCE, in this response, and is never stored or logged.
import { createClient } from '@supabase/supabase-js'
import { handleCreateUser } from '../_shared/credentials.ts'
import { isActiveAdmin } from '../_shared/guard.ts'
import { corsFor, responder } from '../_shared/http.ts'
import { sendTemporaryPassword } from '../_shared/mail.ts'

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
      const b = body as { email?: string; full_name?: string }
      const pw = (out.body as { temporary_password?: string }).temporary_password
      // Still returned to the admin as a fallback in case the email never arrives.
      const emailed = !!pw && !!b.email && await sendTemporaryPassword(env, { email: b.email.trim().toLowerCase(), name: (b.full_name ?? '').trim() }, pw, 'new')
      return reply({ ...(out.body as object), emailed }, 200)
    }
    return reply(out.body, out.status)
  } catch (e) {
    console.error('[admin-create-user] unexpected', (e as Error).name)
    return reply({ code: 'server_error', error: 'Something went wrong. Please try again.' }, 500)
  }
})
