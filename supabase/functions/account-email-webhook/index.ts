// Resend delivery events update aggregate-only account email outcomes.
import { createClient } from '@supabase/supabase-js'

const env = (k: string) => Deno.env.get(k)
const decode64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0))

async function verified(req: Request, raw: string, secret: string) {
  const id = req.headers.get('svix-id') ?? '', timestamp = req.headers.get('svix-timestamp') ?? '', signatures = req.headers.get('svix-signature') ?? ''
  const seconds = Number(timestamp)
  if (!id || !Number.isFinite(seconds) || Math.abs(Date.now() / 1000 - seconds) > 300) return false
  const secretBytes = decode64(secret.replace(/^whsec_/, ''))
  const key = await crypto.subtle.importKey('raw', secretBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const signed = new TextEncoder().encode(`${id}.${timestamp}.${raw}`)
  const digest = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', key, signed))))
  return signatures.split(' ').some(part => { const [version, value] = part.split(','); return version === 'v1' && value === digest })
}

Deno.serve(async req => {
  if (req.method !== 'POST') return Response.json({ error: 'method not allowed' }, { status: 405 })
  const secret = env('RESEND_WEBHOOK_SECRET')
  if (!secret) return Response.json({ error: 'webhook is not configured' }, { status: 503 })
  const raw = await req.text()
  try {
    if (!(await verified(req, raw, secret))) return Response.json({ error: 'invalid signature' }, { status: 401 })
    const event = JSON.parse(raw) as { type?: string; data?: { email_id?: string } }
    const emailId = event.data?.email_id
    const status = event.type === 'email.delivered' ? 'success'
      : ['email.bounced', 'email.failed', 'email.complained', 'email.suppressed'].includes(event.type ?? '') ? 'declined'
      : event.type === 'email.sent' ? 'pending' : null
    if (!emailId || !status) return Response.json({ ok: true, ignored: true })
    const db = createClient(env('SUPABASE_URL')!, env('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: delivery } = await db.from('account_email_deliveries').select('id,profile_id,status').eq('provider_email_id', emailId).maybeSingle()
    if (!delivery) return Response.json({ ok: true, ignored: true })
    // A later nonterminal "sent" event must not undo a terminal result.
    if (delivery.status !== 'success' && delivery.status !== 'declined' || status !== 'pending') {
      await db.from('account_email_deliveries').update({ status, updated_at: new Date().toISOString() }).eq('id', delivery.id)
      await db.from('profiles').update({ email_status: status }).eq('id', delivery.profile_id)
    }
    return Response.json({ ok: true })
  } catch (e) {
    console.error('[account-email-webhook] rejected event', (e as Error).name)
    return Response.json({ error: 'invalid event' }, { status: 400 })
  }
})
