import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent as RPointerEvent } from 'react'
import { CaretLeft, CaretRight, DoorOpen, Sparkle, X } from '@phosphor-icons/react'
import { manilaDate, manilaTime } from '../lib/format'
import { STEP, KIND, addDays, busyFor, currentMinute, isRoomFree, label, longDate, mondayOf, roomDisplayName, roomTypeLabel, toHhmm, toMin, useRoomDay, type Busy, type DayRoom } from '../lib/roomDay'
import { RoomCards, WeekGrid } from './RoomTimelineViews'
import { Button, ErrorState, Skeleton, cx } from './ui'

/** Find a room: every room's day on one timeline (migration 0016). Free gaps are clicked or dragged to book. */

export interface BookingExtras { suggestionId?: string; source: 'nlp'; title: string; repeat: 'none' | 'daily' | 'weekly'; until: string | null; attendees?: number }
export interface Slot { roomId: string; date: string; start: string; end: string; needsApproval: boolean; extras?: BookingExtras }
/** What the assistant asked for: the timeline jumps there, ranks rooms and highlights the time. */
export interface Focus { key: number; date: string; start: string; end: string; summary: string; reasons?: Record<string,string[]>; ranked: string[]; extras: BookingExtras }

interface TimelineScope {
  date: string; start: string; end: string; roomIds: ReadonlySet<string>
  view: 'day' | 'week'
  onViewChange: (view: 'day' | 'week') => void
  onDateChange: (date: string) => void
  onInspect: (id: string, block?: Busy) => void
  onInspectBlock?: (block: Busy) => void
}

const PHONE = '(max-width: 640px)'
const usePhone = () => useSyncExternalStore((cb) => { const m = matchMedia(PHONE); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) }, () => matchMedia(PHONE).matches)

export function RoomTimeline({ onPick, focus, onClearFocus, scope }: { onPick: (slot: Slot) => void; focus?: Focus | null; onClearFocus?: () => void; scope?: TimelineScope }) {
  const today = manilaDate(new Date().toISOString())
  const [internalDate, setInternalDate] = useState(today)
  const date = scope?.date ?? internalDate
  const setDate = scope?.onDateChange ?? setInternalDate
  const [building, setBuilding] = useState('')
  const [seats, setSeats] = useState('')
  const [freeNow, setFreeNow] = useState(false)
  const [sel, setSel] = useState<{ room: DayRoom; from: number; to: number } | null>(null)
  const [showAll, setShowAll] = useState(false)
  const q = useRoomDay(date)
  const window = scope ?? (focus?.date === date ? focus : null)
  const want = window && window.start && window.start < window.end ? { from: toMin(window.start), to: toMin(window.end) } : null
  const applied = useRef(0)
  useEffect(() => { if (focus) { setDate(focus.date); setBuilding(''); setSeats(''); setFreeNow(false); setShowAll(false); setSel(null); setView('day') } }, [focus?.key]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setSel(null) }, [scope?.date])
  const nowMin = currentMinute(date)

  const [internalView, setInternalView] = useState<'day' | 'week'>('day')
  const view = scope?.view ?? internalView
  const setView = scope?.onViewChange ?? setInternalView
  const phone = usePhone()
  const busy = busyFor(q.data, date)

  const rooms = q.data?.rooms ?? []
  const [dayFrom, dayTo] = rooms.length
    ? [Math.min(...rooms.map((r) => toMin(r.opens_at))), Math.max(...rooms.map((r) => toMin(r.closes_at)))]
    : [7 * 60, 19 * 60]
  const span = Math.max(1, dayTo - dayFrom)
  const pct = (m: number) => `${((Math.min(Math.max(m, dayFrom), dayTo) - dayFrom) / span) * 100}%`
  const isFree = (r: DayRoom, from: number, to: number) => isRoomFree(r, busy.get(r.id) ?? [], from, to, nowMin)

  // Once the focused day has loaded, pre-select the best ranked room that is free for the whole requested time.
  useEffect(() => {
    if (!focus || !want || !q.data || q.data.date !== focus.date || applied.current === focus.key) return
    applied.current = focus.key
    const best = focus.ranked.map((id) => rooms.find((r) => r.id === id)).find((r) => r && isFree(r, want.from, want.to))
    if (best) setSel({ room: best, from: want.from, to: want.to })
  })

  const rank = new Map((focus?.ranked ?? []).map((id, i) => [id, i]))
  const narrowed = !!focus && !showAll && rank.size > 0
  const pool = narrowed ? rooms.filter((r) => rank.has(r.id)).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!) : rooms
  const shown = scope ? pool.filter(r => scope.roomIds.has(r.id)) : pool.filter((r) => (!building || r.building === building) && (!seats || r.capacity >= Number(seats))
    && (!freeNow || (date === today && isFree(r, nowMin, nowMin + STEP))))
  const selection = sel && shown.some(r => r.id === sel.room.id && isFree(r, sel.from, sel.to)) ? sel : null
  const single = !!scope && shown.length === 1
  const buildings = [...new Set(rooms.map((r) => r.building))]
  const hours = Array.from({ length: Math.floor(span / 60) + 1 }, (_, i) => dayFrom + i * 60).filter((m) => m <= dayTo)

  // Pointer: click picks one hour from the clicked half hour; drag picks a custom range.
  const drag = useRef<{ room: DayRoom; anchor: number; el: HTMLElement } | null>(null)
  const minuteAt = (el: HTMLElement, x: number) => {
    const r = el.getBoundingClientRect()
    return dayFrom + Math.floor(((Math.min(Math.max(x - r.left, 0), r.width - 1) / r.width) * span) / STEP) * STEP
  }
  const fit = (room: DayRoom, a: number, b: number) => {
    let from = Math.min(a, b), to = Math.max(a, b) + STEP
    if (a === b) to = from + 60
    const next = Math.min(toMin(room.closes_at), ...(busy.get(room.id) ?? []).filter((x) => x.from >= from + STEP).map((x) => x.from))
    to = Math.min(to, next)
    if (!isFree(room, from, to)) { to = from + STEP; if (!isFree(room, from, to)) return null }
    return { room, from, to }
  }
  const down = (room: DayRoom, e: RPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('.rt-block')) return
    const el = e.currentTarget, m = minuteAt(el, e.clientX)
    if (!isFree(room, m, m + STEP)) return
    el.setPointerCapture(e.pointerId)
    drag.current = { room, anchor: m, el }
    setSel(fit(room, m, m))
  }
  const move = (e: RPointerEvent<HTMLDivElement>) => {
    const d = drag.current; if (!d || !(e.buttons & 1)) return
    const m = minuteAt(d.el, e.clientX)
    if (m !== d.anchor) setSel((s) => fit(d.room, d.anchor, m) ?? s)
  }

  return <section className={cx('rt', scope && 'rt-directory')} aria-labelledby="rt-title">
    <header className="rt-bar">
      <h2 id="rt-title" className="sr-only">Room timeline</h2>
      <div className="rt-date">
        <button type="button" className="rt-nav" aria-label={view === 'week' ? 'Previous week' : 'Previous day'} onClick={() => { setDate(addDays(date, view === 'week' ? -7 : -1)); setSel(null) }}><CaretLeft size={16} /></button>
        <TimelineDate date={date} week={view === 'week'} onChange={!scope ? d => { setDate(d); setSel(null) } : undefined} />
        <button type="button" className="rt-nav" aria-label={view === 'week' ? 'Next week' : 'Next day'} onClick={() => { setDate(addDays(date, view === 'week' ? 7 : 1)); setSel(null) }}><CaretRight size={16} /></button>
        {date !== today && <button type="button" className="rt-chip" onClick={() => { setDate(today); setSel(null) }}>Today</button>}
      </div>
      <div className="rt-filters">
        {!scope && buildings.length > 1 && <select className="rt-select" value={building} aria-label="Building" onChange={(e) => setBuilding(e.target.value)}>
          <option value="">All buildings</option>{buildings.map((b) => <option key={b}>{b}</option>)}</select>}
        {!scope && <input className="rt-select rt-seats" type="number" min={1} inputMode="numeric" placeholder="Seats" aria-label="Minimum seats" value={seats} onChange={(e) => setSeats(e.target.value)} />}
        {!scope && view === 'day' && date === today && <button type="button" className="rt-chip" aria-pressed={freeNow} onClick={() => setFreeNow(!freeNow)}>Free now</button>}
        <div className="rt-views" role="group" aria-label="View">
          {(['day', 'week'] as const).map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => { setView(v); setSel(null) }}>{v === 'day' ? 'Day' : 'Week'}</button>)}
        </div>
      </div>
    </header>

    {focus && <div className="rt-focus" role="status">
      <Sparkle size={15} weight="fill" aria-hidden="true" />
      <span>{focus.summary}{selection && <small>{focus.reasons?.[selection.room.id]?.join(' · ')}</small>}{narrowed && <small> · Best {rank.size === 1 ? 'match' : `${rank.size} matches`} first</small>}</span>
      {rank.size > 0 && <button type="button" className="rt-chip" aria-pressed={showAll} onClick={() => setShowAll(!showAll)}>Show all rooms</button>}
      <button type="button" className="rt-nav" aria-label="Clear assistant search" onClick={onClearFocus}><X size={14} /></button>
    </div>}


    {q.isLoading ? <Skeleton className="h-72" />
      : q.isError ? <ErrorState message={/room_day/.test((q.error as Error).message) ? 'Database update needed: apply migration 0016_room_day.sql.' : (q.error as Error).message} onRetry={() => q.refetch()} />
      : !shown.length ? <div className="rt-empty"><DoorOpen size={20} aria-hidden="true" /><p>No rooms match</p></div>
      : view === 'week' ? <WeekGrid weekStart={mondayOf(date)} rooms={shown} today={today} phone={phone} showRoomNames={!!scope} onOpenDay={(d) => { setDate(d); setView('day'); setSel(null) }} />
      : phone ? <RoomCards rooms={shown} busy={busy} nowMin={nowMin} want={want} sel={selection} onSelect={setSel} onInspect={scope?.onInspect} onInspectBlock={scope?.onInspectBlock} single={single} />
      : <div className="rt-scroll">
        <div className="rt-grid" role="grid" aria-label={`Rooms on ${longDate(date)}`}>
          <div className="rt-row rt-row--head" role="row">
            <span className="rt-room" role="columnheader">{single ? '' : <>Room <small>{shown.length}</small></>}</span>
            <div className="rt-track rt-axis" aria-hidden="true">{hours.map((m) => <span key={m} style={{ left: pct(m) }}>{label(m)}</span>)}</div>
          </div>
          {shown.map((r) => {
            const blocks = busy.get(r.id) ?? []
            const active = selection?.room.id === r.id
            return <div key={r.id} className={cx('rt-row', !r.available && 'is-off')} role="row">
              <div className="rt-room" role="rowheader">
                {scope ? <button type="button" className="rt-inspect-room" onClick={() => scope.onInspect(r.id)}><strong>{r.code}</strong><span className="rt-room-name" title={r.name}>{roomDisplayName(r)}</span></button> : <><strong>{r.code}</strong><span className="rt-room-name" title={r.name}>{r.name}</span></>}
                {!single && <small>{r.capacity} seats · {scope ? roomTypeLabel(r.room_type) : r.building_code || r.building}{!r.available ? ' · Unavailable' : r.needs_approval ? ' · Needs approval' : ''}</small>}
              </div>
              <div className="rt-track" role="gridcell" aria-label={`${r.code} free times`} onPointerDown={(e) => down(r, e)} onPointerMove={move} onPointerUp={() => { drag.current = null }}>
                {hours.map((m) => <span key={m} className="rt-line" style={{ left: pct(m) }} aria-hidden="true" />)}
                <span className="rt-closed" style={{ left: 0, width: pct(Math.max(toMin(r.opens_at), dayFrom)) }} aria-hidden="true" />
                <span className="rt-closed" style={{ left: pct(toMin(r.closes_at)), right: 0 }} aria-hidden="true" />
                {want && <span className="rt-want" style={{ left: pct(want.from), width: `calc(${pct(want.to)} - ${pct(want.from)})` }} aria-hidden="true" />}
                {nowMin > dayFrom && <span className="rt-past" style={{ width: pct(nowMin) }} aria-hidden="true" />}
                {blocks.map((b, i) => {
                  const Block = scope ? 'button' : 'span'
                  const pending = b.status === 'pending' || b.status === 'provisional'
                  const title = b.mine && b.title ? b.title : KIND[b.kind]
                  const timeLabel = `${title}${pending ? ' · Pending approval' : ''} · ${label(b.from)} – ${label(b.to)}`
                  return <Block key={i} className={cx('rt-block', `is-${b.mine ? 'mine' : b.kind}`, pending && 'is-pending')}
                    style={{ left: pct(b.from), width: `calc(${pct(b.to)} - ${pct(b.from)})` }} title={timeLabel}
                    {...(scope && { type: 'button', 'aria-label': `${r.code} · ${timeLabel}`, onClick: () => scope.onInspect(r.id, b) })}>
                    <span>{title}</span>
                  </Block>
                })}
                {active && <span className="rt-sel" style={{ left: pct(selection.from), width: `calc(${pct(selection.to)} - ${pct(selection.from)})` }} aria-hidden="true" />}
                {date === today && nowMin >= dayFrom && nowMin <= dayTo && <span className="rt-now" style={{ left: pct(nowMin) }} aria-hidden="true" />}
              </div>
            </div>
          })}
        </div>
      </div>}

    {selection && <div className="rt-pick" role="status">
      <span>{!single && <><strong>{selection.room.code}</strong> {scope ? roomDisplayName(selection.room) : selection.room.name} · </>}{label(selection.from)} – {label(selection.to)}</span>
      {!single && <span className={cx('book-tag', selection.room.needs_approval ? 'is-approval' : 'is-instant')}>{selection.room.needs_approval ? 'Needs approval' : 'Instant'}</span>}
      <span className="rt-pick-actions">
        <button type="button" className="rt-link" onClick={() => setSel(null)}>Clear</button>
        <Button onClick={() => onPick({ roomId: selection.room.id, date, start: toHhmm(selection.from), end: toHhmm(selection.to), needsApproval: selection.room.needs_approval, extras: focus?.date === date && rank.has(selection.room.id) ? focus.extras : undefined })}>Continue</Button>
      </span>
    </div>}

    {view === 'day' && !!shown.length && !(single && phone) && <p className="rt-legend" aria-hidden="true">
      <span className="is-class">Class</span><span className="is-event">Event</span><span className="is-adhoc">Booked</span><span className="is-mine">Yours</span><span className="is-pending">Pending approval</span>
      <span className="rt-hint">{phone ? 'Tap a free time' : 'Click or drag a free time'}</span></p>}
  </section>
}

function TimelineDate({ date, week, onChange }: { date: string; week: boolean; onChange?: (date: string) => void }) {
  const text = week ? `Week of ${longDate(mondayOf(date)).replace(/^\w+, /, '')}` : longDate(date)
  return onChange ? <label className="rt-date-pick"><span>{text}</span><input type="date" value={date} aria-label="Date"
    onChange={e => { if (e.target.value) onChange(e.target.value) }} /></label> : <span className="rt-date-pick"><span>{text}</span></span>
}
