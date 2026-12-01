// Edge Function: delivers Web Push notifications. Triggered every minute by pg_cron (see supabase/cron.sql).
// Server-side only. Secrets (set with `supabase secrets set`): CRON_SECRET,
// VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT. A channel whose secrets are missing is skipped, and nothing is
// marked delivered, so it catches up (within 24 h) once configured.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const env = (k: string) => Deno.env.get(k) ?? ''

interface Note { id: string; user_id: string; type: string; title: string; body: string | null; payload: Record<string, string>; pushed_at: string | null }

function pathFor(n: Note): string {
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

Deno.serve(async (req) => {
  // Only the scheduler may call this. Constant-time-ish compare is unnecessary for a long random secret, but the secret must exist.
  const secret = env('CRON_SECRET')
  if (!secret || req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 })

  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'))
  const { data: notes, error } = await db.from('notifications').select('id,user_id,type,title,body,payload,pushed_at')
    .is('pushed_at', null).gte('created_at', new Date(Date.now() - 24 * 3600_000).toISOString()).order('created_at').limit(50)
  if (error) return new Response(error.message, { status: 500 })
  if (!notes?.length) return Response.json({ pushed: 0 })

  const userIds = [...new Set(notes.map((n) => n.user_id))]
  const { data: subs } = await db.from('push_subscriptions').select('id,user_id,endpoint,p256dh,auth').in('user_id', userIds)

  const pushOn = !!env('VAPID_PUBLIC_KEY') && !!env('VAPID_PRIVATE_KEY') && !!env('VAPID_SUBJECT')
  if (pushOn) webpush.setVapidDetails(env('VAPID_SUBJECT'), env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'))
  let pushed = 0

  for (const n of notes as Note[]) {
    if (!n.pushed_at && pushOn) {
      const mine = (subs ?? []).filter((s) => s.user_id === n.user_id)
      let allOk = true
      for (const s of mine) {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            JSON.stringify({ title: n.title, body: n.body ?? '', url: pathFor(n), tag: n.id }))
          pushed++
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode
          if (code === 404 || code === 410) await db.from('push_subscriptions').delete().eq('id', s.id) // expired subscription
          else allOk = false
        }
      }
      if (allOk) await db.from('notifications').update({ pushed_at: new Date().toISOString() }).eq('id', n.id)
    }
  }
  return Response.json({ pushed })
})
