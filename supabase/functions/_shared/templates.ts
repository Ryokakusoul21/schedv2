// Email templates: each builder returns subject, html and a plain-text twin. No sending happens here.
type Env = (k: string) => string | undefined
export type Email = { subject: string; html: string; text: string }

export const INSTITUTION = 'GRANBY COLLEGES OF SCIENCE AND TECHNOLOGY'
export const SENDER_NAME = 'Granby Colleges of Science and Technology'

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** Builds an absolute link from APP_URL; falls back to the bare path when it is unset. */
export function appUrl(env: Env, path = '/'): string {
  return (env('APP_URL') ?? '').replace(/\/$/, '') + path
}

const linkOf = (env: Env) => (env('APP_URL') ? appUrl(env) : '')

/** Account credentials for a new account or an administrator reset. */
export function temporaryPasswordEmail(env: Env, to: { email: string; name: string }, password: string, kind: 'new' | 'reset'): Email {
  const intro = kind === 'new' ? `An account was created for you at ${INSTITUTION}.` : `Your password at ${INSTITUTION} was reset by the system administrator.`
  const link = linkOf(env)
  return {
    subject: kind === 'new' ? `Your ${SENDER_NAME} account` : `Your ${SENDER_NAME} password was reset`,
    html: `<p>Hello ${esc(to.name)},</p><p>${intro}</p><p>Email: <strong>${esc(to.email)}</strong><br>Temporary password: <strong style="font-family:monospace;font-size:16px">${esc(password)}</strong></p><p>${link ? `<a href="${esc(link)}">Sign in</a>` : 'Sign in'} with these details. You will be asked to choose your own password right away.</p><p>If you were not expecting this email, ignore it and tell the system administrator.</p>`,
    text: `Hello ${to.name},\n\n${intro}\n\nEmail: ${to.email}\nTemporary password: ${password}\n\nSign in${link ? ` at ${link}` : ''} with these details. You will be asked to choose your own password right away.\n\nIf you were not expecting this email, ignore it and tell the system administrator.`,
  }
}

/** Security notice after a person changes or recovers their own password. */
export function passwordChangedEmail(env: Env, to: { name: string }): Email {
  const link = linkOf(env)
  return {
    subject: `Your ${SENDER_NAME} password was changed`,
    html: `<p>Hello ${esc(to.name)},</p><p>The password for your ${INSTITUTION} account was just changed.</p><p>If this was not you, tell the system administrator right away so your account can be secured.</p>${link ? `<p><a href="${esc(link)}">Sign in</a></p>` : ''}`,
    text: `Hello ${to.name},\n\nThe password for your ${INSTITUTION} account was just changed.\n\nIf this was not you, tell the system administrator right away so your account can be secured.${link ? `\n\nSign in: ${link}` : ''}`,
  }
}

/** One in-app notification, delivered by email with an Open link. */
export function notificationEmail(env: Env, n: { title: string; body: string | null }, path: string): Email {
  const link = appUrl(env, path)
  return {
    subject: n.title,
    html: `<p><strong>${esc(n.title)}</strong></p>${n.body ? `<p>${esc(n.body)}</p>` : ''}<p><a href="${esc(link)}">Open</a></p>`,
    text: `${n.title}\n\n${n.body ? `${n.body}\n\n` : ''}Open: ${link}`,
  }
}
