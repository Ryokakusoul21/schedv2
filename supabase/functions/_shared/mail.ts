// Sends email only through the Vercel relay (api/send-mail.ts), which talks to Gmail SMTP. Edge Functions block outbound SMTP ports.
// Needs MAIL_RELAY_URL and MAIL_RELAY_SECRET. Without them nothing is sent: recipient and subject are logged as [mail:dev] (body too, on a local stack only).
// Senders never throw; failures are logged and returned.
import { SENDER_NAME, notificationEmail, passwordChangedEmail, temporaryPasswordEmail, type Email } from './templates.ts'

export { INSTITUTION, appUrl } from './templates.ts'

type Env = (k: string) => string | undefined

export function mailConfigured(env: Env) {
  return !!env('MAIL_RELAY_URL') && !!env('MAIL_RELAY_SECRET')
}

const isLocal = (env: Env) => /^https?:\/\/(127\.0\.0\.1|localhost|host\.docker\.internal)/.test(env('SUPABASE_URL') ?? '')

// The provider value stays 'smtp' because the delivery table only allows resend, smtp, gmail and none.
export type TrackedMail = { status: 'success' | 'pending' | 'declined'; provider: 'smtp' | 'none'; providerEmailId: string | null }

/** Sends one email and reports the outcome. Never throws. */
async function deliver(env: Env, to: string, mail: Email): Promise<TrackedMail> {
  if (!mailConfigured(env)) {
    console.log('[mail:dev]', to, mail.subject, isLocal(env) ? `\n${mail.text}` : '(mail relay not configured)')
    return { status: 'declined', provider: 'none', providerEmailId: null }
  }
  try {
    const res = await fetch(env('MAIL_RELAY_URL')!, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env('MAIL_RELAY_SECRET')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ to, subject: mail.subject, html: mail.html, text: mail.text, fromName: SENDER_NAME }),
      signal: AbortSignal.timeout(20_000),
    })
    if (!res.ok) {
      console.error('[mail] relay rejected', res.status, ((await res.json().catch(() => ({}))) as { code?: string }).code ?? '')
      return { status: 'declined', provider: 'smtp', providerEmailId: null }
    }
    // SMTP has no delivery webhook, so the server accepting the message counts as success.
    return { status: 'success', provider: 'smtp', providerEmailId: null }
  } catch (e) {
    console.error('[mail] relay unreachable', (e as Error).name)
    return { status: 'declined', provider: 'smtp', providerEmailId: null }
  }
}

/** Sends one email. Returns true only if the relay accepted it. */
export async function sendMail(env: Env, to: string, mail: Email): Promise<boolean> {
  return (await deliver(env, to, mail)).status !== 'declined'
}

/** Emails a notification with an Open link to the given in-app path. */
export function sendNotification(env: Env, to: string, n: { title: string; body: string | null }, path: string): Promise<boolean> {
  return sendMail(env, to, notificationEmail(env, n, path))
}

/** Tells a person their password changed. Best effort: the change already happened. */
export function sendPasswordChanged(env: Env, to: { email: string; name: string }): Promise<boolean> {
  return sendMail(env, to.email, passwordChangedEmail(env, to))
}

/** Sends account credentials and returns the delivery outcome. */
export function sendTrackedTemporaryPassword(env: Env, to: { email: string; name: string }, password: string, kind: 'new' | 'reset'): Promise<TrackedMail> {
  return deliver(env, to.email, temporaryPasswordEmail(env, to, password, kind))
}
