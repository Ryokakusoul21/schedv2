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

  const body = await request.json().catch(() => null) as { profile_id?: unknown; password?: unknown; kind?: unknown } | null
  if (!body || typeof body.profile_id !== 'string' || typeof body.password !== 'string' || body.password.length < 8 || body.password.length > 200 || !['new', 'reset'].includes(String(body.kind))) {
    return json(400, { error: 'invalid request' })
  }

  const profile = profiles.find((row: { id: string }) => row.id === body.profile_id)
  const email = profile?.email?.trim().toLowerCase()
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
