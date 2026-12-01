import { createClient } from '@supabase/supabase-js'
import { notificationEmail } from '../supabase/functions/_shared/templates.ts'
import { gmailMailer, mailFailureReason } from './_lib/gmail.ts'

const pathFor = (n: { type: string; payload: Record<string, string> | null }) => {
  const p = n.payload ?? {}
  const range = p.start && p.end ? `start=${encodeURIComponent(p.start)}&end=${encodeURIComponent(p.end)}` : ''
  if (n.type === 'waitlist') return `/book?${p.room_id ? `room=${p.room_id}&` : ''}${range}`
  if (n.type === 'room_unavailable' || n.type === 'bumped') return `/book?${range}`
  if (n.type === 'photo_reminder' && p.booking_id) return `/photo/${p.booking_id}`
  if (n.type === 'photo_flag' || n.type === 'photo_review' || n.type === 'photo_contest') return '/photos'
  if (n.type === 'photo_result' || n.type === 'photo_reviewed') return '/bookings'
  if (n.type === 'approval_request' || n.type === 'approval_reminder') return '/notifications'
  if (n.type === 'reminder') return '/scan'
  return '/notifications'
}

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 })
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: serviceKey } = process.env
  if (!url || !serviceKey) return new Response('notification mail not configured', { status: 500 })
  let send: ReturnType<typeof gmailMailer>
  try { send = gmailMailer() } catch (e) {
    console.error('[notification-email] mail configuration failed', mailFailureReason(e))
    return new Response('notification mail not configured', { status: 500 })
  }

  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const since = new Date(Date.now() - 24 * 3600_000).toISOString()
  const { data: notes, error } = await db.from('notifications').select('id,user_id,type,title,body,payload,created_at')
    .is('emailed_at', null).gte('created_at', since).order('created_at').limit(25)
  if (error) return new Response('could not load notification queue', { status: 500 })
  if (!notes?.length) return Response.json({ sent: 0, declined: 0 })

  const userIds = [...new Set(notes.map((note) => note.user_id))]
  const { data: profiles } = await db.from('profiles').select('id,email,email_notifications,active').in('id', userIds)
  const profileById = new Map((profiles ?? []).map((profile) => [profile.id, profile]))
  let sent = 0
  let declined = 0
  for (const note of notes) {
    const profile = profileById.get(note.user_id)
    if (!profile?.active || !profile.email || !profile.email_notifications) {
      await db.from('notifications').update({ emailed_at: new Date().toISOString() }).eq('id', note.id)
      continue
    }
    try {
      await send(profile.email, notificationEmail((key) => key === 'APP_URL' ? process.env.APP_URL : undefined, note, pathFor(note)))
      await db.from('notifications').update({ emailed_at: new Date().toISOString() }).eq('id', note.id)
      sent++
    } catch (e) {
      console.error('[notification-email] send failed', mailFailureReason(e))
      declined++
    }
  }
  return Response.json({ sent, declined })
}
