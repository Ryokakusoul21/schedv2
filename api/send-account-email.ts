import { createClient } from '@supabase/supabase-js'
import { temporaryPasswordEmail } from '../supabase/functions/_shared/templates.ts'
import { gmailMailer, mailFailureReason } from './_lib/gmail.ts'

const json = (status: number, body: Record<string, unknown>) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export async function POST(request: Request) {
  const token = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  const { SUPABASE_URL: url, SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: serviceKey } = process.env
  if (!token || !url || !anon || !serviceKey) return json(401, { error: 'unauthorized' })

  const asUser = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: auth, error: authError } = await asUser.auth.getUser(token)
  if (authError || !auth.user) return json(401, { error: 'unauthorized' })

  const service = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: caller } = await service.from('profiles').select('roles,active,must_change_password').eq('id', auth.user.id).maybeSingle()
  if (!caller || caller.active !== true || caller.must_change_password === true || !caller.roles?.includes('admin')) return json(403, { error: 'forbidden' })

  const body = await request.json().catch(() => null) as { profile_id?: unknown; password?: unknown; kind?: unknown } | null
  if (!body || typeof body.profile_id !== 'string' || typeof body.password !== 'string' || body.password.length < 8 || body.password.length > 200 || !['new', 'reset'].includes(String(body.kind))) {
    return json(400, { error: 'invalid request' })
  }

  const { data: profile } = await service.from('profiles').select('id,email,full_name,department_id,must_change_password').eq('id', body.profile_id).maybeSingle()
  const { data: target } = await service.auth.admin.getUserById(body.profile_id)
  const email = target.user?.email?.trim().toLowerCase()
  if (!profile || !email || profile.must_change_password !== true || email !== profile.email?.trim().toLowerCase()) return json(409, { error: 'account credentials have changed; issue a new temporary password' })

  let status: 'success' | 'pending' | 'declined' = 'declined'
  let reason = 'smtp_credentials_missing'
  try {
    const mail = temporaryPasswordEmail((key) => key === 'APP_URL' ? process.env.APP_URL : undefined, { email, name: profile.full_name ?? '' }, body.password, body.kind as 'new' | 'reset')
    const send = gmailMailer()
    await send(email, mail)
    status = 'pending'
    reason = ''
  } catch (error) {
    reason = mailFailureReason(error)
    const e = error as { code?: string; responseCode?: number }
    console.error('[account-email] send failed', reason, e.code ?? '', e.responseCode ?? '')
  }

  const { error: logError } = await service.from('account_email_deliveries').insert({
    profile_id: profile.id, department_id: profile.department_id, status, provider: 'gmail', provider_email_id: null,
  })
  if (logError) console.error('[account-email] delivery log failed', logError.code)
  const { error: updateError } = await service.from('profiles').update({ email_status: status }).eq('id', profile.id)
  if (updateError) console.error('[account-email] profile status update failed', updateError.code)

  return json(200, { emailed: status !== 'declined', email_status: status, email: status !== 'declined' ? email : undefined, reason: reason || undefined })
}
