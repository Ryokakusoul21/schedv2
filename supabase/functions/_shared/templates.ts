// Email templates: each builder returns subject, html and a plain-text twin. No sending happens here.
type Env = (k: string) => string | undefined
export type Email = { subject: string; html: string; text: string }

export const INSTITUTION = 'GRANBY COLLEGES OF SCIENCE AND TECHNOLOGY'
export const SENDER_NAME = 'Granby Colleges of Science and Technology'

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** Builds an absolute link from APP_URL; falls back to the bare path when it is unset. */
export function appUrl(env: Env, path = '/'): string {
  return baseUrl(env) + path
}

/** APP_URL, else the Vercel production domain, else empty. */
function baseUrl(env: Env): string {
  const vercel = env('VERCEL_PROJECT_PRODUCTION_URL')
  return (env('APP_URL') || (vercel ? `https://${vercel}` : '')).replace(/\/$/, '')
}

const linkOf = (env: Env) => baseUrl(env)

/** The single-use link for a new account (setup) or a forgotten or reset password. Throws when no site address is configured. */
export function resetLinkEmail(env: Env, to: { name: string }, token: string, kind: 'setup' | 'reset', ttlMinutes: number): Email {
  const base = baseUrl(env)
  if (!base) throw Object.assign(new Error('Site address missing'), { code: 'EAPPURL' })
  const link = `${base}/reset-password?token=${encodeURIComponent(token)}`
  const life = ttlMinutes >= 60 ? `${Math.round(ttlMinutes / 60)} hours` : `${ttlMinutes} minutes`
  const heading = kind === 'setup' ? 'Set your password' : 'Reset your password'
  const intro = kind === 'setup' ? `An account was created for you at ${INSTITUTION}. Choose your password to sign in.` : 'We received a request to reset the password for your account.'
  const button = kind === 'setup' ? 'Set password' : 'Reset password'
  const note = `This link can be used once and expires in ${life}.`
  const ignore = kind === 'setup' ? 'If you were not expecting this email, ignore it and tell the system administrator.' : 'If you did not request this, you can safely ignore this email. Your password will not change.'
  return {
    subject: kind === 'setup' ? `Set your ${SENDER_NAME} password` : `Reset your ${SENDER_NAME} password`,
    html: `<h2>${heading}</h2><p>Hello ${esc(to.name)},</p><p>${esc(intro)}</p><p><a href="${esc(link)}" style="display:inline-block;background:#2148DB;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">${button}</a></p><p style="color:#64748B;font-size:13px">Or paste this link into your browser:<br><a href="${esc(link)}">${esc(link)}</a></p><p>${note}</p><p>${ignore}</p><p style="color:#64748B;font-size:12px">${INSTITUTION}. This is an automated message. Please do not reply.</p>`,
    text: `Hello ${to.name},

${intro}

${button}: ${link}

${note}

${ignore}

${INSTITUTION}. This is an automated message. Please do not reply.`,
  }
}

/** The temporary password an administrator sent. It expires and must be replaced at first sign-in. */
export function tempPasswordEmail(env: Env, to: { name: string }, password: string, hours: number): Email {
  const link = linkOf(env)
  const note = `It expires in ${hours} hours. You will be asked to choose your own password when you sign in.`
  const ignore = 'If you were not expecting this email, tell the system administrator.'
  return {
    subject: `Your ${SENDER_NAME} temporary password`,
    html: `<h2>Your temporary password</h2><p>Hello ${esc(to.name)},</p><p>An administrator set up your account at ${INSTITUTION}. Sign in with this temporary password:</p><p style="font-family:monospace;font-size:18px;background:#F1F5F9;padding:12px 16px;border-radius:8px;display:inline-block">${esc(password)}</p>${link ? `<p><a href="${esc(link)}">Sign in</a></p>` : ''}<p>${note}</p><p>${ignore}</p><p style="color:#64748B;font-size:12px">${INSTITUTION}. This is an automated message. Please do not reply.</p>`,
    text: `Hello ${to.name},

An administrator set up your account at ${INSTITUTION}. Sign in with this temporary password:

${password}
${link ? `\nSign in: ${link}\n` : ''}
${note}

${ignore}

${INSTITUTION}. This is an automated message. Please do not reply.`,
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
