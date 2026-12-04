import { Link } from 'react-router-dom'
import { MagnifyingGlass, QrCode, CalendarBlank, Clock, CheckCircle, Camera } from '@phosphor-icons/react'
import { useBookingLocation, useFacultyDash, useLatestFlaggedPhoto, useNextClass, useRoomsNow } from '../hooks/useData'
import { ErrorState, Skeleton, StatusDot } from '../components/ui'
import { DashboardFrame, DashboardTile } from '../components/DashboardFrame'
import { fmtDate, fmtTime, parseRange } from '../lib/format'

const photoLabel = { clean: 'Clean', needs_attention: 'Needs attention', unclear: 'Under review' } as const

export default function FacultyDashboard() {
  const dash = useFacultyDash()
  const classes = useNextClass('faculty')
  const rooms = useRoomsNow()
  const d = dash.data
  const next = d?.next_booking
  const slot = next ? parseRange(next.time_range) : null
  const location = useBookingLocation(next?.id)
  const flagged = useLatestFlaggedPhoto(d?.last_photo === 'needs_attention')
  const inventory = rooms.data ?? []
  const bookable = [
    ...inventory.filter(r => r.status === 'available'),
    ...inventory.filter(r => r.status === 'needs_approval'),
  ].slice(0, 6)

  return (
    <DashboardFrame action={{ label: 'Find a room', to: '/book' }} secondary={{ label: 'Scan QR', to: '/scan' }} metrics={<>
      <DashboardTile label="Upcoming bookings" value={d?.bookings_count ?? '—'} to="/bookings" icon={<CalendarBlank size={18} />} />
      <DashboardTile label="Awaiting approval" value={d?.awaiting_approval ?? '—'} to="/bookings" icon={<Clock size={18} />} />
      <DashboardTile label="Check-in rate" value={d?.checkin_rate == null ? '—' : `${d.checkin_rate}%`} icon={<CheckCircle size={18} />} />
      <DashboardTile label="Last room photo" value={d?.last_photo ? photoLabel[d.last_photo] : '—'} to={flagged.data ? `/bookings?booking=${flagged.data.booking_id}` : '/bookings'} icon={<Camera size={18} />} />
    </>}>
      <section aria-label="Next booking" className="flex flex-col gap-4">
        {dash.isLoading ? <Skeleton className="h-32" /> : dash.isError ? (
          <ErrorState message={dash.error.message} onRetry={() => dash.refetch()} />
        ) : next && slot ? (
          <div className="next-slot">
            <p className="mb-3 text-sm font-medium text-ink-soft">Next booking · {fmtDate(slot.start)}</p>
            <Link to={`/bookings?booking=${next.id}`}>
              <strong>{next.room_name}</strong>
              <span className="slot-time">{fmtTime(slot.start)} – {fmtTime(slot.end)}</span>
              <span className="schedule-caption">
                {[location.data?.buildings?.name, location.data?.floor != null && `Floor ${location.data.floor}`,
                  next.status === 'pending' && 'Awaiting approval', next.status === 'provisional' && 'Provisional'].filter(Boolean).join(' · ')}
              </span>
            </Link>
          </div>
        ) : <p className="text-ink-soft">You have no upcoming bookings.</p>}
        <div className={`timetable-actions${!next && !dash.isLoading && !dash.isError ? ' order-first' : ''}`}>
          <Link to="/book" className="bg-primary text-white hover:bg-primary-hover"><MagnifyingGlass size={18} />Find a room</Link>
          <Link to="/scan" className="border border-line bg-surface text-primary hover:bg-surface-muted"><QrCode size={18} />Scan QR</Link>
        </div>
      </section>

      <section aria-label="Next class" className="flex flex-col gap-3">
        {classes.isLoading ? <Skeleton className="h-28" /> : classes.isError ? (
          <ErrorState message={classes.error.message} onRetry={() => classes.refetch()} />
        ) : classes.data ? (() => {
          const slot = parseRange(classes.data.time_range)
          return <div className="next-slot">
            <p className="mb-3 text-sm font-medium text-ink-soft">{classes.data.starts_today ? "Today's next class" : 'Next scheduled class'} · {fmtDate(slot.start)}</p>
            <Link to="/schedule"><strong>{classes.data.title}</strong><span className="slot-time">{fmtTime(slot.start)} – {fmtTime(slot.end)}</span><span className="schedule-caption">{classes.data.room_name}</span></Link>
          </div>
        })() : <p className="text-ink-soft">No upcoming assigned classes. <Link className="text-primary" to="/schedule">Open Schedule</Link></p>}
      </section>

      <div className="campus-room-list">
        <section aria-labelledby="rooms-heading" aria-busy={rooms.isLoading}>
          <div className="timetable-section-title"><h2 id="rooms-heading">Rooms available now</h2><Link to="/book" className="timetable-link">Search all</Link></div>
          {rooms.isError ? <ErrorState message={rooms.error.message} onRetry={() => rooms.refetch()} />
            : rooms.isLoading ? <Skeleton className="mt-3 h-24" />
            : bookable.length ? <ul>{bookable.map(r => (
              <li key={r.room_id}><Link className="room-line" to={`/book?room=${r.room_id}`}>
                <div className="min-w-0"><strong>{r.name}</strong><p className="schedule-caption">{r.building} · {r.capacity} seats</p></div>
                <StatusDot status={r.status} />
              </Link></li>
            ))}</ul> : <p className="py-4 text-sm">{inventory.length ? 'No rooms are free right now. Search for a later time.' : 'No rooms have been added yet.'}</p>}
          {!!bookable.length && <p className="schedule-caption mt-3">Search by time for longer bookings.</p>}
        </section>


      </div>
    </DashboardFrame>
  )
}
