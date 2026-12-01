import { Buildings, CheckCircle, Clock, Hourglass } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useJoinWaitlist, type FindResult, type FoundRoom } from '../hooks/useBooking'
import { Button, Card } from './ui'
import { FormError } from './form'
import { fmtRange, fmtTime, manilaDate, manilaTime } from '../lib/format'

interface Props {
  data: FindResult
  searched: { start: string; end: string }
  onPick: (room: FoundRoom) => void
  /** Re-run the search for another time (tapped from "nearest times that work"). */
  onRetime: (date: string, start: string, end: string) => void
  pageSize?: number
}

/** Ranked results with Instant / Needs approval labels, plus the fallbacks: other buildings, nearest times, waitlist. */
export function RoomResults({ data, searched, onPick, onRetime, pageSize }: Props) {
  const wait = useJoinWaitlist()
  const [visible, setVisible] = useState(pageSize ?? data.results.length)
  return (
    <section className="space-y-3" aria-live="polite">
      {data.relaxed_building && (
        <p className="flex items-start gap-2 rounded-xl bg-accent-light p-3 text-sm text-warning">
          <Buildings size={20} className="mt-0.5 shrink-0" />Nothing free in that building, so these rooms are in other buildings.
        </p>
      )}
      {data.results.length > 0 && <>
        <div className={pageSize ? 'book-results-title' : 'timetable-section-title flex-wrap'}>
          <h2 tabIndex={pageSize ? -1 : undefined}>{data.results.length} {data.results.length === 1 ? 'room' : 'rooms'} available</h2>
          <p className="schedule-caption">{fmtRange(`[${searched.start},${searched.end})`)}</p>
        </div>
        <ul>{data.results.slice(0, pageSize ? visible : undefined).map(r => {
          const action = r.instant ? 'Book room' : 'Request approval'
          const label = pageSize ? (r.instant ? action : `${action} for`) : (r.instant ? 'Book' : 'Request')
          return <li className={pageSize ? 'book-room-row' : 'room-match'} key={r.room_id}>
            <div>
              <h3>{r.name}</h3>
              {!!r.reasons?.length && <p className="schedule-caption">{r.reasons.join(' · ')}</p>}
              <p className="schedule-caption">{pageSize ? `${r.building} · ${r.capacity} seats` : `${r.building} · Floor ${r.floor}`}</p>
            </div>
            {!pageSize && <div className="text-sm"><p>{r.capacity} seats</p>{!!r.equipment.length && <p className="schedule-caption">{r.equipment.join(' · ')}</p>}</div>}
            <Button variant="outline" aria-label={`${label} ${r.name}`} onClick={() => onPick(r)}>{action}</Button>
          </li>
        })}</ul>
        {!!pageSize && visible < data.results.length && (
          <button type="button" className="book-link" onClick={() => setVisible(n => n + pageSize)}>Show more rooms</button>
        )}
      </>}
      {data.results.length === 0 && (
        <Card className="space-y-3 p-4">
          <h2 className="font-semibold" tabIndex={pageSize ? -1 : undefined}>No room is free for that time</h2>
          {data.alternative_times.length > 0 && (
            <>
              <p className="text-sm text-ink-soft">Nearest times that work:</p>
              <div className="space-y-2">
                {data.alternative_times.map((a) => (
                  <button key={a.start} className="press flex min-h-14 w-full items-center gap-3 rounded-xl border border-line bg-surface px-3 text-left hover:bg-surface-muted"
                    onClick={() => onRetime(manilaDate(a.start), manilaTime(a.start), manilaTime(a.end))}>
                    <Clock size={20} className="shrink-0 text-primary" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">{fmtTime(new Date(a.start))} – {fmtTime(new Date(a.end))}</span>
                      <span className="block truncate text-xs text-ink-soft">{a.top_room.name} · {a.top_room.building}</span>
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
          {wait.isSuccess ? (
            <p className="flex items-center gap-2 text-sm text-success"><CheckCircle size={20} weight="fill" />You’re on the waitlist. We’ll notify you if a room opens.</p>
          ) : (
            <Button variant="outline" className="w-full" disabled={wait.isPending} onClick={() => wait.mutate(searched)}><Hourglass size={20} />Notify me if a room opens up</Button>
          )}
          <FormError error={wait.error} />
          <p className="text-xs text-ink-soft">Waitlisted? <Link to="/bookings" className="font-semibold text-primary">See your waitlist</Link></p>
        </Card>
      )}
    </section>
  )
}
