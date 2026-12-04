import { Skeleton } from './ui'
import { manilaDate, manilaTime } from '../lib/format'
import { KIND, STEP, busyFor, currentMinute, freeGaps, label as clock, toHhmm, toMin, useRoomDay } from '../lib/roomDay'
import type { Slot } from './RoomTimeline'

type Row = { key: string; from: number; to: number; text: string; color: string; free?: boolean }
const COLOR = { class: 'var(--primary)', event: 'var(--accent-yellow)', adhoc: 'var(--text-secondary)', mine: 'var(--success)', free: 'var(--border)' }

/** Compact list of what is left today for one room, with free times that start a booking. */
export function RoomToday({ roomId, needsApproval, onPick }: { roomId: string; needsApproval: boolean; onPick: (slot: Slot) => void }) {
  const today = manilaDate(new Date().toISOString())
  const q = useRoomDay(today)
  if (q.isLoading) return <Skeleton className="h-24" />
  const room = q.data?.rooms.find(r => r.id === roomId)
  if (!room) return null
  const nowMin = currentMinute(today), blocks = busyFor(q.data, today).get(roomId) ?? []
  const rows: Row[] = [
    ...blocks.filter(b => b.to > nowMin).map((b, i) => ({ key: `b${i}`, from: b.from, to: b.to, color: COLOR[b.mine ? 'mine' : b.kind], text: b.mine && b.title ? b.title : KIND[b.kind] })),
    ...freeGaps(room, blocks, nowMin).map((g, i) => ({ key: `f${i}`, from: g.from, to: g.to, color: COLOR.free, text: 'Free', free: true })),
  ].sort((a, b) => a.from - b.from)
  if (!rows.length) return <p className="text-sm text-ink-soft">{room.available ? 'Nothing left today' : 'Unavailable today'}</p>
  return <ul className="divide-y divide-line" aria-label="Rest of today">{rows.map(r => <li key={r.key} className="flex items-center gap-3 py-2 text-sm">
    <i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r.color }} aria-hidden="true" />
    <span className="w-36 shrink-0 tabular-nums text-ink-soft">{clock(r.from)} – {clock(r.to)}</span>
    <span className="min-w-0 flex-1 truncate font-medium">{r.text}</span>
    {r.free && <button type="button" className="shrink-0 text-xs font-semibold text-primary" title="Books the first hour" onClick={() => onPick({ roomId, date: today, start: toHhmm(r.from), end: toHhmm(Math.min(r.to, r.from + 60)), needsApproval })}>Book</button>}
  </li>)}</ul>
}

const iso = (date: string, minute: number) => `${date}T${toHhmm(minute)}:00+08:00`

/** Start and end pickers limited to the free window around the chosen time. */
export function TimeAdjust({ roomId, start, end, onChange }: { roomId: string; start: string; end: string; onChange: (start: string, end: string) => void }) {
  const date = manilaDate(start)
  const q = useRoomDay(date)
  const room = q.data?.rooms.find(r => r.id === roomId)
  if (!room) return null
  const blocks = busyFor(q.data, date).get(roomId) ?? []
  const from = toMin(manilaTime(start)), to = toMin(manilaTime(end))
  const gap = freeGaps(room, blocks, currentMinute(date)).find(g => g.from <= from && g.to >= to)
  if (!gap) return null
  const steps = (a: number, b: number) => { const out: number[] = []; for (let m = Math.ceil(a / STEP) * STEP; m <= b; m += STEP) out.push(m); return out }
  const uniq = (list: number[]) => [...new Set(list)].sort((a, b) => a - b)
  const starts = uniq([from, gap.from, ...steps(gap.from, gap.to - STEP)]).filter(m => m < gap.to)
  const ends = uniq([to, gap.to, ...steps(from + STEP, gap.to)]).filter(m => m > from)
  const pick = 'min-h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm'
  return <div className="grid grid-cols-2 gap-3 rounded-2xl border border-line bg-surface p-4">
    <label className="space-y-1 text-xs text-ink-soft">Start<select className={pick} value={from} onChange={e => { const m = Number(e.target.value); const next = Math.min(gap.to, m + (to - from)); onChange(iso(date, m), iso(date, next > m ? next : Math.min(gap.to, m + STEP))) }}>{starts.map(m => <option key={m} value={m}>{clock(m)}</option>)}</select></label>
    <label className="space-y-1 text-xs text-ink-soft">End<select className={pick} value={to} onChange={e => onChange(start, iso(date, Number(e.target.value)))}>{ends.map(m => <option key={m} value={m}>{clock(m)}</option>)}</select></label>
  </div>
}
