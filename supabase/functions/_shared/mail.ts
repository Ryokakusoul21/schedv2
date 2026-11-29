// Sends email through Gmail (GMAIL_USER + GMAIL_APP_PASSWORD) or, if those are unset, Resend (RESEND_API_KEY + MAIL_FROM).
// With neither configured nothing is sent. Gmail uses port 465 because Supabase Edge Functions block port 587.
// Loaded lazily (Deno-only specifier) so the browser type-check that shares this folder does not try to resolve it.
const NODEMAILER = 'npm:nodemailer@6.9.16'

type Env = (k: string) => string | undefined
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export const INSTITUTION = 'GRANBY COLLEGES OF SCIENCE AND TECHNOLOGY'
const SENDER_NAME = 'Granby Colleges of Science and Technology'

export function mailConfigured(env: Env) {
  return (!!env('GMAIL_USER') && !!env('GMAIL_APP_PASSWORD')) || (!!env('RESEND_API_KEY') && !!env('MAIL_FROM'))
}

/** Sends one email. Returns true only if the mail service accepted it. */
export async function sendMail(env: Env, to: string, subject: string, html: string): Promise<boolean> {
  try {
    const user = env('GMAIL_USER'), pass = env('GMAIL_APP_PASSWORD')
    if (user && pass) {
      const { default: nodemailer } = await import(NODEMAILER)
      const t = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass: pass.replace(/\s/g, '') } })
      await t.sendMail({ from: `"${SENDER_NAME}" <${user}>`, to, subject, html })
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
