import { createClient } from '@supabase/supabase-js'
import { issueLink } from '../supabase/functions/_shared/passwordReset.ts'
import { issueDeps, json, serviceClient, supabaseConfig } from './_lib/passwordLinks.ts'
import { mailFailureReason } from './_lib/gmail.ts'

/** Administrator only: emails a password link to a person (a new account or a reset). No password is created or shown. */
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
  if (!caller || caller.active !== true || caller.must_change_password === true || !caller.roles?.includes('admin')) return json(403, { error: 'forbidden' })

  const body = await request.json().catch(() => null) as { profile_id?: unknown; kind?: unknown } | null
  if (typeof body?.profile_id !== 'string') return json(400, { error: 'invalid request', reason: 'profile_id_missing' })
  if (!['new', 'reset'].includes(String(body.kind))) return json(400, { error: 'invalid request', reason: 'email_kind_invalid' })
  const profile = profiles.find((row: { id: string }) => row.id === body.profile_id)
  const email = profile?.email?.trim().toLowerCase()
  if (!profile || !email || profile.active !== true) return json(404, { error: 'not found' })

  let status: 'pending' | 'declined' = 'declined', reason = ''
  try {
    const sent = await issueLink({ id: profile.id, full_name: profile.full_name ?? '', email }, body.kind === 'new' ? 'setup' : 'reset', issueDeps(service))
    if (sent) status = 'pending'; else reason = 'too_many_links'
  } catch (error) {
    reason = (error as { code?: string }).code === 'EAPPURL' ? 'site_address_missing' : mailFailureReason(error)
    console.error('[reset-link] send failed', reason)
  }

  await asUser.from('profiles').update({ email_status: status }).eq('id', profile.id)
  const { error: logError } = await service.from('account_email_deliveries').insert({ profile_id: profile.id, department_id: profile.department_id, status, provider: 'gmail', provider_email_id: null })
  if (logError) console.error('[reset-link] delivery log failed', logError.code)
  await service.from('audit_log').insert({ actor_id: auth.user.id, action: 'password_link_sent', entity: 'profile', entity_id: profile.id, detail: { kind: body.kind } })

  return json(200, { emailed: status !== 'declined', email_status: status, email: status !== 'declined' ? email : undefined, reason: reason || undefined })
}
