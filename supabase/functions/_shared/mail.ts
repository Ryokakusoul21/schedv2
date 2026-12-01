// Sends email through SMTP (SMTP_* or GMAIL_USER + GMAIL_APP_PASSWORD) or, if unset, Resend (RESEND_API_KEY + MAIL_FROM).
// With neither configured nothing is sent: the recipient and subject are logged as [mail:dev] (body too, on a local stack only).
// Gmail uses port 465 because Supabase Edge Functions block port 587. Senders never throw; failures are logged and returned.
// Loaded lazily (Deno-only specifier) so the browser type-check that shares this folder does not try to resolve it.
import { SENDER_NAME, notificationEmail, passwordChangedEmail, temporaryPasswordEmail, type Email } from './templates.ts'

export { INSTITUTION, appUrl } from './templates.ts'

const NODEMAILER = 'npm:nodemailer@6.9.16'

type Env = (k: string) => string | undefined
type Transport = { sendMail: (m: Record<string, unknown>) => Promise<unknown> }

function smtpConfig(env: Env) {
  const user = env('SMTP_USER') ?? env('GMAIL_USER')
  const pass = env('SMTP_PASSWORD') ?? env('GMAIL_APP_PASSWORD')
  const host = env('SMTP_HOST') ?? (user && pass ? 'smtp.gmail.com' : undefined)
  const port = Number(env('SMTP_PORT') ?? (host === 'smtp.gmail.com' ? 465 : 587))
  return host && user && pass && Number.isInteger(port) && port > 0
    ? { host, port, secure: port === 465, user, pass: pass.replace(/\s/g, ''), from: env('EMAIL_FROM') ?? user }
    : null
}
const smtpFrom = (from: string) => from.includes('<') ? from : `"${SENDER_NAME}" <${from}>`

let cached: { key: string; transport: Transport } | null = null
async function transportFor(smtp: NonNullable<ReturnType<typeof smtpConfig>>): Promise<Transport> {
  const key = `${smtp.host}:${smtp.port}:${smtp.user}:${smtp.pass}`
  if (cached?.key === key) return cached.transport
  const { default: nodemailer } = await import(NODEMAILER)
  const transport = nodemailer.createTransport({ host: smtp.host, port: smtp.port, secure: smtp.secure, auth: { user: smtp.user, pass: smtp.pass } }) as Transport
  cached = { key, transport }
  return transport
}

export function mailConfigured(env: Env) {
  return !!smtpConfig(env) || (!!env('RESEND_API_KEY') && !!env('MAIL_FROM'))
}

const providerOf = (env: Env): TrackedMail['provider'] => smtpConfig(env) ? 'smtp' : env('RESEND_API_KEY') && env('MAIL_FROM') ? 'resend' : 'none'
const isLocal = (env: Env) => /^https?:\/\/(127\.0\.0\.1|localhost|host\.docker\.internal)/.test(env('SUPABASE_URL') ?? '')

export type TrackedMail = { status: 'success' | 'pending' | 'declined'; provider: 'resend' | 'smtp' | 'none'; providerEmailId: string | null }

/** Sends one email and reports the outcome. Never throws. */
async function deliver(env: Env, to: string, mail: Email): Promise<TrackedMail> {
  const provider = providerOf(env)
  try {
    if (provider === 'smtp') {
      const smtp = smtpConfig(env)!
      await (await transportFor(smtp)).sendMail({ from: smtpFrom(smtp.from), to, subject: mail.subject, html: mail.html, text: mail.text })
      // SMTP has no delivery webhook, so the server accepting the message counts as success.
      return { status: 'success', provider, providerEmailId: null }
    }
    if (provider === 'resend') {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${env('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: env('MAIL_FROM'), to, subject: mail.subject, html: mail.html, text: mail.text }),
      })
      if (!res.ok) { console.error('[mail] resend rejected', res.status); return { status: 'declined', provider, providerEmailId: null } }
      const result = await res.json() as { id?: string }
      return { status: 'pending', provider, providerEmailId: result.id ?? null }
    }
    console.log('[mail:dev]', to, mail.subject, isLocal(env) ? `\n${mail.text}` : '(mail not configured)')
    return { status: 'declined', provider, providerEmailId: null }
  } catch (e) {
    console.error('[mail] send failed', (e as Error).name, (e as { code?: string }).code ?? '')
    return { status: 'declined', provider, providerEmailId: null }
  }
}

/** Sends one email. Returns true only if the mail service accepted it. */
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

/** Sends account credentials and returns the provider reference used by the signed delivery webhook. */
export function sendTrackedTemporaryPassword(env: Env, to: { email: string; name: string }, password: string, kind: 'new' | 'reset'): Promise<TrackedMail> {
  return deliver(env, to.email, temporaryPasswordEmail(env, to, password, kind))
}
