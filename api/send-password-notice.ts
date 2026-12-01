import { createClient } from '@supabase/supabase-js'
import { passwordChangedEmail } from '../supabase/functions/_shared/templates.ts'
import { gmailMailer, mailFailureReason } from './_lib/gmail.ts'

const json = (status: number, body: Record<string, unknown>) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export async function POST(request: Request) {
  const token = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL
  const anon = process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY
  if (!token || !url || !anon) return json(401, { error: 'unauthorized' })
  const client = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false } })
  const { data: auth, error } = await client.auth.getUser(token)
  if (error || !auth.user?.email) return json(401, { error: 'unauthorized' })
  const { data: profile } = await client.from('profiles').select('full_name').eq('id', auth.user.id).maybeSingle()
  try {
    const send = gmailMailer()
    await send(auth.user.email, passwordChangedEmail((key) => key === 'APP_URL' ? process.env.APP_URL : undefined, { name: profile?.full_name ?? '' }))
    return json(200, { sent: true })
  } catch (e) {
    const reason = mailFailureReason(e)
    console.error('[password-notice] send failed', reason)
    return json(502, { sent: false, reason })
  }
}
