import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowsClockwise, CalendarBlank, Camera, Hourglass } from '@phosphor-icons/react'
import { useMyBookings } from '../hooks/useData'
import { useCancelBooking, useLeaveWaitlist, useMyWaitlist } from '../hooks/useBooking'
import { finalResult, useContestPhoto, useMyPhotos, type MyPhoto } from '../hooks/usePhotos'
import { VenueReservations } from '../components/VenueReservations'
import { Button, Card, EmptyState, ErrorState, SectionTitle, Skeleton, cx } from '../components/ui'
import { ConfirmButton, FormError, inputCls } from '../components/form'
import { fmtRange, parseRange } from '../lib/format'

const tone: Record<string, string> = {
  confirmed: 'bg-success/10 text-success',
  pending: 'bg-accent-light text-warning',
  provisional: 'bg-accent-light text-warning',
  declined: 'bg-danger/10 text-danger',
  released: 'bg-surface-muted text-ink-soft',
  cancelled: 'bg-surface-muted text-ink-soft',
  completed: 'bg-surface-muted text-ink-soft',
}
const LIVE = ['confirmed', 'pending', 'provisional']
const HOUR = 3_600_000

/** Photo status for one booking, with a way to contest a flag. A person always makes the final call. */
function PhotoRow({ photo }: { photo: MyPhoto }) {
  const contest = useContestPhoto()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const res = finalResult(photo)
  const flagged = res === 'needs_attention' && !photo.contested
  const text = photo.contested ? 'Photo: under review' : res === 'clean' ? 'Photo: looks clean' : res === 'needs_attention' ? 'Photo: flagged for review' : 'Photo: a person will take a look'
  return (
    <div className="space-y-2 border-t border-line pt-3">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className={cx('font-medium', res === 'needs_attention' && 'text-warning')}>{text}</span>
        {flagged && !open && <button className="font-semibold text-primary" onClick={() => setOpen(true)}>Contest</button>}
      </div>
      {open && (
        <div className="space-y-2">
          <textarea aria-label="Why do you think this flag is wrong?" rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Tell the reviewer what happened" className={`${inputCls} py-2`} />
          <FormError error={contest.error} />
          <div className="flex gap-2">
            <Button className="min-h-10 flex-1" disabled={contest.isPending || reason.trim().length < 5} onClick={() => contest.mutate({ photo: photo.id, reason }, { onSuccess: () => setOpen(false) })}>Send to reviewer</Button>
            <Button variant="ghost" className="min-h-10" onClick={() => setOpen(false)}>Cancel</Button>
          </div>
        </div>
      )}
    </div>
  )
}

export default function Bookings() {
  const [params] = useSearchParams()
  const selectedId = params.get('booking')
  const q = useMyBookings(selectedId)
  const photos = useMyPhotos()
  const waitlist = useMyWaitlist()
  const cancel = useCancelBooking()
  const leave = useLeaveWaitlist()
  const nav = useNavigate()
  const now = Date.now()

  const photoByBooking = new Map((photos.data ?? []).map((p) => [p.booking_id, p]))
  const upcomingInSeries = (series: string, from: Date) =>
    (q.data ?? []).filter((x) => x.series_id === series && LIVE.includes(x.status) && parseRange(x.time_range).start >= from).length
  const waits = (waitlist.data ?? []).filter((w) => parseRange(w.time_range).end.getTime() > now)

  return (
    <div className="workspace-page workspace-page--form space-y-3">
      <SectionTitle>My Bookings</SectionTitle>
      {!selectedId && <VenueReservations />}
      {selectedId && <Link className="timetable-link" to="/bookings">All my bookings</Link>}
      {q.isLoading ? (
        [0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)
      ) : q.isError ? (
        <ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} />
      ) : selectedId && !q.data?.some(b => b.id === selectedId) ? (
        <Card className="p-4">This booking is unavailable.</Card>
      ) : !q.data?.length ? (
        <Card>
          <EmptyState icon={<CalendarBlank size={24} />} title="No room bookings yet" action={<Button className="min-h-10" onClick={() => nav('/book')}>Find a Room</Button>} />
        </Card>
      ) : (
        q.data.filter(b => !selectedId || b.id === selectedId).map((b) => {
          const { start, end } = parseRange(b.time_range)
          const canCancel = LIVE.includes(b.status) && b.kind !== 'class' && end.getTime() > now
          const more = b.series_id ? upcomingInSeries(b.series_id, start) : 0
          const photo = photoByBooking.get(b.id)
          // Same window the server enforces: from 10 minutes before the end until 6 hours after, only if you checked in.
          const canPhoto = !photo && b.status === 'confirmed' && b.kind === 'adhoc' && !!b.checked_in_at && now >= end.getTime() - 10 * 60_000 && now <= end.getTime() + 6 * HOUR
          return (
            <Card key={b.id} className="space-y-3 p-4">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{b.rooms?.name ?? 'Room'}</div>
                  <div className="truncate text-sm text-ink-soft">{b.title}</div>
                  <div className="text-sm text-ink-soft">{fmtRange(b.time_range)}</div>
                  {b.kind === 'class' && <div className="mt-1 inline-flex rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">Class schedule</div>}
                  {b.series_id && <div className="mt-1 inline-flex items-center gap-1 text-xs text-ink-soft"><ArrowsClockwise size={14} />Repeating</div>}
                </div>
                <span className={cx('rounded-full px-2.5 py-1 text-xs font-semibold capitalize', tone[b.status])}>{b.status}</span>
              </div>
              {canPhoto && <Link to={`/photo/${b.id}`} className="block"><Button variant="outline" className="min-h-10 w-full"><Camera size={20} />Take a photo of the room</Button></Link>}
              {photo && <PhotoRow photo={photo} />}
              {canCancel && (
                <div className="flex flex-wrap gap-2">
                  <ConfirmButton label="Cancel" confirmLabel="Confirm cancel" disabled={cancel.isPending} onConfirm={() => cancel.mutate({ id: b.id, series: false })} />
                  {more > 1 && <ConfirmButton label={`Cancel this and ${more - 1} later`} confirmLabel="Confirm cancel all" disabled={cancel.isPending} onConfirm={() => cancel.mutate({ id: b.id, series: true })} />}
                </div>
              )}
            </Card>
          )
        })
      )}
      <FormError error={cancel.error} />

      {!selectedId && waits.length > 0 && (
        <>
          <div className="pt-4"><SectionTitle>Waitlist</SectionTitle></div>
          {waits.map((w) => {
            const { start, end } = parseRange(w.time_range)
            const open = `/book?${w.room_id ? `room=${w.room_id}&` : ''}start=${encodeURIComponent(start.toISOString())}&end=${encodeURIComponent(end.toISOString())}`
            return (
              <Card key={w.id} className="flex items-center gap-3 p-4">
                <Hourglass size={22} className="shrink-0 text-warning" />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{w.rooms?.name ?? 'Any room'}</div>
                  <div className="text-sm text-ink-soft">{fmtRange(w.time_range)}</div>
                  {w.notified_at && <Link to={open} className="text-sm font-semibold text-primary">A room opened up — book it</Link>}
                </div>
                <Button variant="ghost" className="min-h-10 px-3 text-sm" disabled={leave.isPending} onClick={() => leave.mutate(w.id)}>Remove</Button>
              </Card>
            )
          })}
        </>
      )}
    </div>
  )
}
