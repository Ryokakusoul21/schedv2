import { createClient } from '@supabase/supabase-js'
import { temporaryPasswordEmail } from '../supabase/functions/_shared/templates.ts'
import { gmailMailer, mailFailureReason } from './_lib/gmail.ts'

const json = (status: number, body: Record<string, unknown>) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export async function POST(request: Request) {
  const token = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL
  const anon = process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY
  if (!token || !url || !anon) return json(401, { error: 'unauthorized', reason: 'supabase_public_config_missing' })

  const asUser = createClient(url, anon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: auth, error: authError } = await asUser.auth.getUser(token)
  if (authError || !auth.user) return json(401, { error: 'unauthorized' })

  const { data: profiles, error: adminError } = await asUser.rpc('admin_users')
  if (adminError || !profiles) return json(403, { error: 'forbidden' })
  const caller = profiles.find((row: { id: string }) => row.id === auth.user.id)
  if (!caller || caller.active !== true || caller.must_change_password === true || !caller.roles?.includes('admin')) return json(403, { error: 'forbidden' })

  const body = await request.json().catch(() => null) as Record<string, unknown> | null
  const profileId = typeof body?.profile_id === 'string' ? body.profile_id
    : typeof body?.user_id === 'string' ? body.user_id
    : typeof body?.id === 'string' ? body.id : ''
  const password = typeof body?.password === 'string' ? body.password
    : typeof body?.temporary_password === 'string' ? body.temporary_password : ''
  const kind = body?.kind ?? body?.operation
  if (!body) return json(400, { error: 'invalid request', reason: 'invalid_json' })
  if (!profileId) return json(400, { error: 'invalid request', reason: 'profile_id_missing' })
  if (password.length < 8 || password.length > 200) return json(400, { error: 'invalid request', reason: 'temporary_password_invalid' })
  if (!['new', 'reset'].includes(String(kind))) return json(400, { error: 'invalid request', reason: 'email_kind_invalid' })

  const profile = profiles.find((row: { id: string }) => row.id === profileId)
  const email = profile?.email?.trim().toLowerCase()
  if (!profile || !email || profile.must_change_password !== true) return json(409, { error: 'account credentials have changed; issue a new temporary password' })

  let status: 'success' | 'pending' | 'declined' = 'declined'
  let reason = 'smtp_credentials_missing'
  try {
    const mail = temporaryPasswordEmail((key) => key === 'APP_URL' ? process.env.APP_URL : undefined, { email, name: profile.full_name ?? '' }, password, kind as 'new' | 'reset')
    const send = gmailMailer()
    await send(email, mail)
    status = 'pending'
    reason = ''
  } catch (error) {
    reason = mailFailureReason(error)
    const e = error as { code?: string; responseCode?: number }
    console.error('[account-email] send failed', reason, e.code ?? '', e.responseCode ?? '')
  }

  const { error: updateError } = await asUser.from('profiles').update({ email_status: status }).eq('id', profile.id)
  if (updateError) console.error('[account-email] profile status update failed', updateError.code)
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (serviceKey) {
    const service = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const { error: logError } = await service.from('account_email_deliveries').insert({
      profile_id: profile.id, department_id: profile.department_id, status, provider: 'gmail', provider_email_id: null,
    })
    if (logError) console.error('[account-email] delivery log failed', logError.code)
  }

  return json(200, { emailed: status !== 'declined', email_status: status, email: status !== 'declined' ? email : undefined, reason: reason || undefined })
}
