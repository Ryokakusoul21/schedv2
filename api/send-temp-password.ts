import { createClient } from '@supabase/supabase-js'
import { handleSendTempPassword } from '../supabase/functions/_shared/credentials.ts'
import { tempPasswordEmail } from '../supabase/functions/_shared/templates.ts'
import { json, serviceClient, supabaseConfig } from './_lib/passwordLinks.ts'
import { gmailMailer, mailFailureReason } from './_lib/gmail.ts'

/** Super Administrator only: sets a random temporary password and emails it (new account or reset). It is never returned here. */
export async function POST(request: Request) {
  const token = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  const { url, anon } = supabaseConfig()
  const service = serviceClient()
  if (!token || !url || !anon) return json(401, { error: 'unauthorized', reason: 'supabase_public_config_missing' })
  if (!service) return json(503, { error: 'unavailable', reason: 'service_key_missing' })

  const asUser = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false } })
  const { data: auth, error: authError } = await asUser.auth.getUser(token)
  if (authError || !auth.user) return json(401, { error: 'unauthorized' })
  const { data: profiles, error: adminError } = await asUser.rpc('admin_users')
  if (adminError || !profiles) return json(403, { error: 'forbidden' })
  const caller = profiles.find((row: { id: string }) => row.id === auth.user.id)
  const callerOk = !!caller && caller.active === true && caller.must_change_password !== true && !!caller.roles?.includes('admin')
  const body = await request.json().catch(() => null) as { profile_id?: unknown } | null
  const profile = profiles.find((row: { id: string }) => row.id === body?.profile_id)

  const canAttempt = callerOk && profile?.active === true && !!profile.email && profile.id !== auth.user.id
  let deliveryId: string | null = null
  if (canAttempt) {
    const { data: delivery, error: logError } = await service.from('account_email_deliveries').insert({
      profile_id: profile.id, department_id: profile.department_id, status: 'pending', provider: 'gmail',
    }).select('id').single()
    if (logError) console.error('[temp-password] pending delivery log failed', logError.code)
    deliveryId = delivery?.id ?? null
    await service.from('profiles').update({ email_status: 'pending' }).eq('id', profile.id)
  }

  let reason = ''
  const out = await handleSendTempPassword(body, {
    caller: { id: auth.user.id },
    callerIsAdmin: async () => callerOk,
    findTarget: async () => (profile?.active === true && profile.email ? { id: profile.id, full_name: profile.full_name ?? '', email: String(profile.email).trim().toLowerCase() } : null),
    setPassword: async (id, password) => { const { error } = await service.auth.admin.updateUserById(id, { password }); if (error) throw new Error(error.message) },
    markTemporary: async (id, expiresAt) => { const { error } = await service.from('profiles').update({ must_change_password: true, temp_password_expires_at: expiresAt.toISOString() }).eq('id', id); if (error) throw new Error(error.message) },
    revokeSessions: async (id) => { await service.rpc('revoke_user_sessions', { p_user: id }) },
    send: async (to, password, hours) => {
      try { await gmailMailer()(to.email, tempPasswordEmail((key) => process.env[key], { name: to.name }, password, hours)) } catch (error) {
        reason = mailFailureReason(error); console.error('[temp-password] send failed', reason)
        throw Object.assign(new Error(reason), { code: reason })
      }
    },
  }).catch((error: Error) => { console.error('[temp-password] failed', error.message); return null })
  if (!out) {
    if (canAttempt) await finishEmailAttempt(service, profile.id, deliveryId, 'failed')
    return json(500, { error: 'server_error', reason: 'temp_password_failed' })
  }
  if (out.status !== 200) return json(out.status, out.body)

  const status = out.sent ? 'sent' : 'failed'
  if (canAttempt) await finishEmailAttempt(service, profile.id, deliveryId, status)
  await service.from('audit_log').insert({ actor_id: auth.user.id, action: 'temp_password_sent', entity: 'profile', entity_id: profile.id, detail: { emailed: out.sent === true } })
  return json(200, { ...out.body, email_status: status })
}

async function finishEmailAttempt(service: NonNullable<ReturnType<typeof serviceClient>>, profileId: string, deliveryId: string | null, status: 'sent' | 'failed') {
  await service.from('profiles').update({ email_status: status }).eq('id', profileId)
  const query = deliveryId
    ? service.from('account_email_deliveries').update({ status, updated_at: new Date().toISOString() }).eq('id', deliveryId)
    : service.from('account_email_deliveries').insert({ profile_id: profileId, status, provider: 'gmail', provider_email_id: null })
  const { error } = await query
  if (error) console.error('[temp-password] delivery log update failed', error.code)
}
