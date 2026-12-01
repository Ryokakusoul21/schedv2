import nodemailer from 'nodemailer'
import type { Email } from '../../supabase/functions/_shared/templates.ts'

let transport: ReturnType<typeof nodemailer.createTransport> | null | undefined

export function gmailMailer() {
  if (transport === undefined) {
    const host = process.env.SMTP_HOST
    if (!host) throw Object.assign(new Error('SMTP host missing'), { code: 'EHOSTMISSING' })
    const port = Number(process.env.SMTP_PORT ?? 587)
    if (![465, 587].includes(port)) throw Object.assign(new Error('SMTP port invalid'), { code: 'EINVALIDPORT' })
    const user = process.env.SMTP_USER?.trim()
    const pass = process.env.SMTP_PASSWORD?.replace(/\s/g, '')
    if ((user && !pass) || (!user && pass)) throw Object.assign(new Error('SMTP credentials incomplete'), { code: 'ECREDENTIALSINCOMPLETE' })
    transport = nodemailer.createTransport({
      host, port, secure: port === 465,
      auth: user && pass ? { user, pass } : undefined,
    })
  }

  const mailTransport = transport
  if (!mailTransport) throw Object.assign(new Error('SMTP transport unavailable'), { code: 'ENOTCONFIGURED' })
  const sender = process.env.EMAIL_FROM ?? process.env.SMTP_USER
  if (!sender) throw Object.assign(new Error('Sender address missing'), { code: 'EINVALIDSENDER' })
  const senderAddress = sender.match(/<([^<>]+)>/)?.[1] ?? sender
  if (!/^[^\s@<>]+@[^\s@<>]+$/.test(senderAddress)) throw Object.assign(new Error('Sender invalid'), { code: 'EINVALIDSENDER' })
  return (to: string, mail: Email) => mailTransport.sendMail({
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
    : e.code === 'EHOSTMISSING' ? 'smtp_host_missing'
    : e.code === 'ECREDENTIALSINCOMPLETE' ? 'smtp_credentials_incomplete'
    : 'smtp_send_failed'
}
