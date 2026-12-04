import { useQueries } from '@tanstack/react-query'
import { addDays, bookedPct, busyFor, freeGaps, KIND, label, roomDayQuery, roomDisplayName, roomTypeLabel, toMin, type Busy, type DayRoom } from '../lib/roomDay'
import { ErrorState, Skeleton, cx } from './ui'

/** Week heat grid and phone room cards for the Find a room timeline. */

type Sel = { room: DayRoom; from: number; to: number } | null
const DOW = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const short = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' })
const heat = (p: number) => (p >= 85 ? 'is-full' : p >= 50 ? 'is-busy' : p > 0 ? 'is-some' : '')

/** Rooms by day, shaded by how much of each room's opening hours is booked. Clicking a cell opens that day. */
export function WeekGrid({ weekStart, rooms, today, phone, showRoomNames = false, onOpenDay }: { weekStart: string; rooms: DayRoom[]; today: string; phone: boolean; showRoomNames?: boolean; onOpenDay: (date: string) => void }) {
  const dates = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const days = useQueries({ queries: dates.map((d) => roomDayQuery(d)) })
  const failed = days.find(day => day.isError)
  if (failed) return <ErrorState message={failed.error.message} onRetry={() => failed.refetch()} />
  if (days.slice(0, 6).some((q) => q.isLoading)) return <Skeleton className="h-72" />
  const busy = days.map((q, i) => busyFor(q.data, dates[i]))
  const cols = busy[6] && rooms.some((r) => busy[6].get(r.id)?.length) ? 7 : 6

  // Phone: one row per day with full day names and the share of the listed rooms' hours that is booked.
  if (phone) return <ul className="rt-days">{dates.slice(0, cols).map((d, i) => {
    const open = rooms.filter((r) => r.available)
    const p = open.length ? Math.round(open.reduce((s, r) => s + bookedPct(r, busy[i].get(r.id) ?? []), 0) / open.length) : 0
    const free = open.filter((r) => bookedPct(r, busy[i].get(r.id) ?? []) < 50).length
    return <li key={d}><button type="button" className={cx('rt-day', d === today && 'is-today', d < today && 'is-past')} onClick={() => onOpenDay(d)}>
      <span className="rt-day-name">{DOW[i]}<small> {short(d)}</small></span>
      <>
        <span className="rt-day-bar" role="progressbar" aria-label="Booked" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100}><span className={heat(p) || 'is-some'} style={{ width: `${Math.max(p, 2)}%` }} /></span>
        <span className="rt-day-note">{p}% booked · {free} of {open.length} rooms mostly free</span></>
    </button></li>
  })}</ul>

  return <div className="rt-week-wrap">
    <table className="rt-week">
      <caption className="sr-only">Share of opening hours booked per room and day</caption>
      <thead><tr><th scope="col">Room</th>{dates.slice(0, cols).map((d, i) => {
        return <th key={d} scope="col" className={cx(d === today && 'is-today')}>
          <span className="rt-dow">{DOW[i]}</span><small>{short(d)}</small></th>
      })}</tr></thead>
      <tbody>{rooms.map((r) => <tr key={r.id}>
        <th scope="row"><strong>{r.code}</strong>{showRoomNames && <small>{roomDisplayName(r)}</small>}<small>{r.capacity} seats{showRoomNames && ` · ${roomTypeLabel(r.room_type)}`}</small></th>
        {dates.slice(0, cols).map((d, i) => {
          const p = bookedPct(r, busy[i].get(r.id) ?? [])
          const past = d < today
          return <td key={d}><button type="button" className={cx('rt-heat', !r.available ? 'is-closed' : heat(p), past && 'is-past')}
            onClick={() => onOpenDay(d)} aria-label={`${r.code}, ${DOW[i]} ${short(d)}: ${!r.available ? 'unavailable' : `${p}% booked`}. Open day`}>
            {!r.available ? '–' : `${p}%`}</button></td>
        })}
      </tr>)}</tbody>
    </table>
    <p className="rt-legend" aria-hidden="true"><span className="rt-heat-key">Free</span><span className="rt-heat-key is-some">Some use</span><span className="rt-heat-key is-busy">Busy</span><span className="rt-heat-key is-full">Nearly full</span><span className="rt-hint">Tap a day to book</span></p>
  </div>
}

/** Phone layout: one card per room with a full-width day strip and tappable free-time chips. */
export function RoomCards({ rooms, busy, nowMin, want, sel, onSelect, onInspect, onInspectBlock, single }: { single?: boolean; rooms: DayRoom[]; busy: Map<string, Busy[]>; nowMin: number; want: { from: number; to: number } | null; sel: Sel; onSelect: (s: Sel) => void; onInspect?: (id: string) => void; onInspectBlock?: (block: Busy) => void }) {
  return <ul className="rt-cards">{rooms.map((r) => {
    const open = toMin(r.opens_at), close = toMin(r.closes_at), span = close - open
    const at = (m: number) => `${((Math.min(Math.max(m, open), close) - open) / span) * 100}%`
    const blocks = busy.get(r.id) ?? []
    const gaps = freeGaps(r, blocks, nowMin)
    const fits = want && gaps.some((g) => g.from <= want.from && g.to >= want.to)
    return <li key={r.id} className={cx('rt-card', !r.available && 'is-off')}>
      {!single && <div className="rt-card-head">
        {onInspect ? <button type="button" className="rt-inspect-room" onClick={() => onInspect(r.id)}><strong>{r.code}</strong> {roomDisplayName(r)}</button> : <span><strong>{r.code}</strong> {r.name}</span>}
        <span className={cx('book-tag', !r.available ? 'is-off' : r.needs_approval ? 'is-approval' : 'is-instant')}>{!r.available ? 'Unavailable' : r.needs_approval ? 'Needs approval' : 'Instant'}</span>
      </div>}
      {!single && <small className="rt-card-meta">{r.capacity} seats · {onInspect ? roomTypeLabel(r.room_type) : r.building}</small>}
      <div className="rt-strip" aria-hidden="true">
        {nowMin > open && <span className="rt-past" style={{ width: at(nowMin) }} />}
        {want && <span className="rt-want" style={{ left: at(want.from), width: `calc(${at(want.to)} - ${at(want.from)})` }} />}
        {blocks.map((b, i) => <span key={i} className={cx('rt-block', `is-${b.mine ? 'mine' : b.kind}`, b.status === 'pending' && 'is-pending')} style={{ left: at(b.from), width: `calc(${at(b.to)} - ${at(b.from)})` }} title={b.mine && b.title ? b.title : KIND[b.kind]} />)}
      </div>
      {onInspectBlock && blocks.some(block => block.to > nowMin) && <div className="rt-card-bookings" aria-label="Busy times">
        {blocks.filter(block => block.to > nowMin).map((block, i) => <button key={`${block.starts}-${i}`} type="button" onClick={() => onInspectBlock(block)}>
          {KIND[block.kind]} Â· {label(block.from)} â€“ {label(block.to)} <span>Find another room</span>
        </button>)}
      </div>}
      <div className="rt-strip-axis" aria-hidden="true"><span>{label(open)}</span><span>{label(Math.round((open + close) / 120) * 60)}</span><span>{label(close)}</span></div>
      {!r.available ? null
        : !gaps.length ? <p className="rt-card-none">No free time left</p>
        : <div className="rt-gaps" role="group" aria-label={`${r.code} free times`}>
          {fits && <button type="button" className="rt-gap is-want" aria-pressed={sel?.room.id === r.id && sel.from === want.from && sel.to === want.to}
            onClick={() => onSelect({ room: r, from: want.from, to: want.to })}>{label(want.from)} – {label(want.to)}</button>}
          {gaps.map((g) => {
            const to = Math.min(g.to, g.from + 60)
            const on = sel?.room.id === r.id && sel.from === g.from && sel.to === to
            return <button key={g.from} type="button" className="rt-gap" aria-pressed={on} onClick={() => onSelect({ room: r, from: g.from, to })}
              aria-label={`Book ${r.code} from ${label(g.from)} to ${label(to)}, free until ${label(g.to)}`}>
              {label(g.from)}<small> free until {label(g.to)}</small></button>
          })}
        </div>}
    </li>
  })}</ul>
}
