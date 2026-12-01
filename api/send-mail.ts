// Vercel Node route that sends one email over SMTP for the Supabase Edge Functions, which cannot reach port 587.
// Env: SMTP_USER, SMTP_PASSWORD, MAIL_RELAY_SECRET, optional SMTP_HOST, SMTP_PORT, EMAIL_FROM.
import { timingSafeEqual } from 'node:crypto'
import nodemailer from 'nodemailer'

const json = (status: number, body: Record<string, unknown>) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max

function authorized(request: Request, secret: string | undefined) {
  const given = Buffer.from((request.headers.get('authorization') ?? '').replace(/^Bearer /, ''))
  const want = Buffer.from(secret ?? '')
  return want.length > 0 && given.length === want.length && timingSafeEqual(given, want)
}

export async function POST(request: Request) {
  const env = process.env
  if (!authorized(request, env.MAIL_RELAY_SECRET)) return json(401, { error: 'unauthorized' })

  const user = env.SMTP_USER
  const pass = env.SMTP_PASSWORD?.replace(/\s/g, '')
  if (!user || !pass) return json(500, { error: 'mail not configured' })

  const body = await request.json().catch(() => null) as Record<string, unknown> | null
  if (!body || !isText(body.to, 320) || !isText(body.subject, 300) || !isText(body.html, 200_000) || !isText(body.text, 200_000)) return json(400, { error: 'invalid body' })
  if (!/^[^\s@<>]+@[^\s@<>]+$/.test(body.to)) return json(400, { error: 'invalid recipient' })

  const port = Number(env.SMTP_PORT ?? 465)
  const sender = env.EMAIL_FROM ?? user
  const name = isText(body.fromName, 100) ? body.fromName.replace(/["<>\r\n]/g, '') : 'RoomWise'
  try {
    const transport = nodemailer.createTransport({ host: env.SMTP_HOST ?? 'smtp.gmail.com', port, secure: port === 465, auth: { user, pass } })
    await transport.sendMail({ from: sender.includes('<') ? sender : `"${name}" <${sender}>`, to: body.to, subject: body.subject, html: body.html, text: body.text })
    return json(200, { ok: true })
  } catch (e) {
    console.error('[mail-relay] send failed', (e as Error).name, (e as { code?: string }).code ?? '')
    return json(502, { error: 'send failed', code: (e as { code?: string }).code ?? null })
  }
}
