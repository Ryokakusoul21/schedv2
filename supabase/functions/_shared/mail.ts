// Sends email through Gmail (GMAIL_USER + GMAIL_APP_PASSWORD) or, if those are unset, Resend (RESEND_API_KEY + MAIL_FROM).
// With neither configured nothing is sent. Gmail uses port 465 because Supabase Edge Functions block port 587.
// Loaded lazily (Deno-only specifier) so the browser type-check that shares this folder does not try to resolve it.
const NODEMAILER = 'npm:nodemailer@6.9.16'

type Env = (k: string) => string | undefined
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export const INSTITUTION = 'GRANBY COLLEGES OF SCIENCE AND TECHNOLOGY'
const SENDER_NAME = 'Granby Colleges of Science and Technology'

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

export function mailConfigured(env: Env) {
  return !!smtpConfig(env) || (!!env('RESEND_API_KEY') && !!env('MAIL_FROM'))
}

/** Sends one email. Returns true only if the mail service accepted it. */
export async function sendMail(env: Env, to: string, subject: string, html: string): Promise<boolean> {
  try {
    const smtp = smtpConfig(env)
    if (smtp) {
      const { default: nodemailer } = await import(NODEMAILER)
      const t = nodemailer.createTransport({ host: smtp.host, port: smtp.port, secure: smtp.secure, auth: { user: smtp.user, pass: smtp.pass } })
      await t.sendMail({ from: smtpFrom(smtp.from), to, subject, html })
      return true
    }
    if (env('RESEND_API_KEY') && env('MAIL_FROM')) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${env('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: env('MAIL_FROM'), to, subject, html }),
      })
      return res.ok
    }
    return false
  } catch (e) {
    console.error('[mail] send failed', (e as Error).name)
    return false
  }
}

/** Emails a temporary password, for a new account or a reset. */
export function sendTemporaryPassword(env: Env, to: { email: string; name: string }, password: string, kind: 'new' | 'reset'): Promise<boolean> {
  const app = (env('APP_URL') ?? '').replace(/\/$/, '')
  const intro = kind === 'new' ? `An account was created for you at ${INSTITUTION}.` : `Your password at ${INSTITUTION} was reset by the system administrator.`
  const html = `<p>Hello ${esc(to.name)},</p>
<p>${intro}</p>
<p>Email: <strong>${esc(to.email)}</strong><br>Temporary password: <strong style="font-family:monospace;font-size:16px">${esc(password)}</strong></p>
<p>${app ? `<a href="${esc(app + '/')}">Sign in</a>` : 'Sign in'} with these details. You will be asked to choose your own password right away.</p>
<p>If you were not expecting this email, ignore it and tell the system administrator.</p>`
  const subject = kind === 'new' ? `Your ${SENDER_NAME} account` : `Your ${SENDER_NAME} password was reset`
  return sendMail(env, to.email, subject, html)
}

export type TrackedMail = { status: 'success' | 'pending' | 'declined'; provider: 'resend' | 'smtp' | 'none'; providerEmailId: string | null }

/** Sends account credentials and returns the provider reference used by the signed delivery webhook. */
export async function sendTrackedTemporaryPassword(env: Env, to: { email: string; name: string }, password: string, kind: 'new' | 'reset'): Promise<TrackedMail> {
  const app = (env('APP_URL') ?? '').replace(/\/$/, '')
  const intro = kind === 'new' ? `An account was created for you at ${INSTITUTION}.` : `Your password at ${INSTITUTION} was reset by the system administrator.`
  const html = `<p>Hello ${esc(to.name)},</p><p>${intro}</p><p>Email: <strong>${esc(to.email)}</strong><br>Temporary password: <strong style="font-family:monospace;font-size:16px">${esc(password)}</strong></p><p>${app ? `<a href="${esc(app + '/')}">Sign in</a>` : 'Sign in'} with these details. You will be asked to choose your own password right away.</p><p>If you were not expecting this email, ignore it and tell the system administrator.</p>`
  const subject = kind === 'new' ? `Your ${SENDER_NAME} account` : `Your ${SENDER_NAME} password was reset`
  try {
    const smtp = smtpConfig(env)
    if (smtp) {
      const { default: nodemailer } = await import(NODEMAILER)
      const t = nodemailer.createTransport({ host: smtp.host, port: smtp.port, secure: smtp.secure, auth: { user: smtp.user, pass: smtp.pass } })
      await t.sendMail({ from: smtpFrom(smtp.from), to: to.email, subject, html })
      // SMTP has no delivery webhook, so the server accepting the message counts as success.
      return { status: 'success', provider: 'smtp', providerEmailId: null }
    }
    const key = env('RESEND_API_KEY'), from = env('MAIL_FROM')
    if (key && from) {
      const res = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from, to: to.email, subject, html }) })
      if (!res.ok) { console.error('[mail] resend rejected', res.status); return { status: 'declined', provider: 'resend', providerEmailId: null } }
      const result = await res.json() as { id?: string }
      return { status: 'pending', provider: 'resend', providerEmailId: result.id ?? null }
    }
    return { status: 'declined', provider: 'none', providerEmailId: null }
  } catch (e) {
    console.error('[mail] account email failed', (e as Error).name, (e as { code?: string }).code ?? '')
    return { status: 'declined', provider: smtpConfig(env) ? 'smtp' : env('RESEND_API_KEY') ? 'resend' : 'none', providerEmailId: null }
  }
}
