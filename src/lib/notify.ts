/** Notification payloads and where each notification type leads. */

export type Payload = { booking_id?: string; room_id?: string; start?: string; end?: string; photo_id?: string }

/** Where a notification should take you, if anywhere. */
export function action(type: string, p: Payload): { to: string; label: string } | null {
  const range = p.start && p.end ? `start=${encodeURIComponent(p.start)}&end=${encodeURIComponent(p.end)}` : ''
  if (type === 'waitlist') return { to: `/book?${p.room_id ? `room=${p.room_id}&` : ''}${range}`, label: 'Book it now' }
  if (type === 'room_unavailable' || type === 'bumped') return { to: `/book?${range}`, label: 'Find another room' }
  if (type === 'photo_reminder' && p.booking_id) return { to: `/photo/${p.booking_id}`, label: 'Take the photo' }
  if (type === 'photo_flag' || type === 'photo_review' || type === 'photo_contest') return { to: '/photos', label: 'Review the photo' }
  if (type === 'photo_result' || type === 'photo_reviewed') return { to: '/bookings', label: 'View my bookings' }
  if (type === 'reminder') return { to: '/scan', label: 'Scan to check in' }
  return null
}

export type NoticeTone = 'attention' | 'reminder' | 'update'
const ATTENTION = ['approval_request', 'approval_reminder', 'photo_flag', 'photo_contest', 'room_unavailable', 'bumped', 'declined', 'takeover']
const REMINDER = ['reminder', 'photo_reminder', 'waitlist']

/** Category shown on the notification, by type. */
export const noticeTone = (type: string): NoticeTone => ATTENTION.includes(type) ? 'attention' : REMINDER.includes(type) ? 'reminder' : 'update'

/** Link for the panel: the type's own action, approval requests to Approvals, else the full list. */
export function noticeLink(type: string, p: Payload): string {
  if (type === 'approval_request' || type === 'approval_reminder') return '/approvals'
  return action(type, p)?.to ?? '/notifications'
}
