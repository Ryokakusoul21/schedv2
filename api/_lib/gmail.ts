import nodemailer from 'nodemailer'
import type { Email } from '../../supabase/functions/_shared/templates.ts'

export function gmailMailer() {
  const user = process.env.SMTP_USER
  const pass = process.env.SMTP_PASSWORD?.replace(/\s/g, '')
  if (!user || !pass) throw Object.assign(new Error('SMTP credentials missing'), { code: 'ENOTCONFIGURED' })
  const port = Number(process.env.SMTP_PORT ?? 465)
  if (![465, 587].includes(port)) throw Object.assign(new Error('SMTP port invalid'), { code: 'EINVALIDPORT' })
  const sender = process.env.EMAIL_FROM ?? user
  const senderAddress = sender.match(/<([^<>]+)>/)?.[1] ?? sender
  if (!/^[^\s@<>]+@[^\s@<>]+$/.test(senderAddress)) throw Object.assign(new Error('Sender invalid'), { code: 'EINVALIDSENDER' })
  const transport = nodemailer.createTransport({ host: process.env.SMTP_HOST ?? 'smtp.gmail.com', port, secure: port === 465, auth: { user, pass } })
  return (to: string, mail: Email) => transport.sendMail({
    from: sender.includes('<') ? sender : `"Granby Colleges of Science and Technology" <${sender}>`,
    to, subject: mail.subject, html: mail.html, text: mail.text,
  })
}

export function mailFailureReason(error: unknown) {
  const e = error as { code?: string; responseCode?: number }
  return e.code === 'EAUTH' || e.responseCode === 535 ? 'smtp_auth_failed'
    : e.code === 'EENVELOPE' || e.responseCode === 550 ? 'smtp_sender_or_recipient_rejected'
    : e.code === 'ETIMEDOUT' || e.code === 'ECONNECTION' || e.code === 'ESOCKET' ? 'smtp_connection_failed'
    : e.code === 'ENOTCONFIGURED' ? 'smtp_credentials_missing'
    : e.code === 'EINVALIDPORT' ? 'smtp_port_invalid'
    : e.code === 'EINVALIDSENDER' ? 'sender_address_invalid'
    : 'smtp_send_failed'
}
