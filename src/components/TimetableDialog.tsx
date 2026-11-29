import { useState } from 'react'
import { CaretLeft, CaretRight } from '@phosphor-icons/react'
import { useBusyBlocks, type Building, type Room } from '../hooks/useStaffData'
import { hhmm, layoutBlocks, shiftWeek, weekDays, weekStart } from '../lib/campus'
import { Button, Skeleton, cx } from './ui'
import { Dialog } from './Dialog'

const KIND: Record<string, { label: string; cls: string }> = {
  class: { label: 'Class', cls: 'border-primary bg-primary/15 text-primary' },
  event: { label: 'Event', cls: 'border-warning bg-accent-light text-warning' },
  adhoc: { label: 'Booking', cls: 'border-success bg-success/15 text-success' },
}
const todayKey = () => new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10)
const dayLabel = (key: string) => new Date(key + 'T00:00:00Z').toLocaleDateString('en-PH', { weekday: 'long', day: 'numeric', timeZone: 'UTC' })
const to12 = (t: string) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` }

/**
 * A room's week at a glance. Shows only WHEN the room is busy and what kind of booking it is: no names, no titles
 * (the database function behind it returns nothing else, so the privacy rules hold).
 */
export function TimetableDialog({ room, building, onClose }: { room: Room; building: Building; onClose: () => void }) {
  const [start, setStart] = useState(() => weekStart(todayKey()))
  const end = shiftWeek(start, 1)
  const q = useBusyBlocks(room.id, `${start}T00:00:00+08:00`, `${end}T00:00:00+08:00`)
  const boxes = layoutBlocks(q.data ?? [], building.opens_at, building.closes_at)
  const days = weekDays(start, boxes.some((b) => b.day === weekDays(start, true)[6]))
  const o = Number(hhmm(building.opens_at).slice(0, 2)), c = Math.ceil((Number(hhmm(building.closes_at).slice(0, 2)) * 60 + Number(hhmm(building.closes_at).slice(3))) / 60)
  const hours = Array.from({ length: Math.max(c - o, 1) }, (_, i) => o + i)
  const HEIGHT = 440
  const title = `${dayLabel(days[0])} – ${dayLabel(days[days.length - 1])}`

  return (
    <Dialog title={`${room.code} · ${room.name}: timetable`} onClose={onClose} wide>
      <div className="mb-3 flex items-center justify-between gap-2">
        <Button variant="outline" className="min-h-10 px-3" aria-label="Previous week" onClick={() => setStart(shiftWeek(start, -1))}><CaretLeft size={18} /></Button>
        <div className="text-center text-sm font-semibold">{title}<div className="text-xs font-normal text-ink-soft">{start === weekStart(todayKey()) ? 'This week' : <button className="font-semibold text-primary" onClick={() => setStart(weekStart(todayKey()))}>Back to this week</button>}</div></div>
        <Button variant="outline" className="min-h-10 px-3" aria-label="Next week" onClick={() => setStart(shiftWeek(start, 1))}><CaretRight size={18} /></Button>
      </div>

      {q.isLoading ? <Skeleton className="h-96" /> : q.isError ? <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-danger">{(q.error as Error).message}</p> : (
        <>
          <div className="flex gap-1" aria-hidden>
            <div className="w-9 shrink-0 text-[10px] text-ink-soft">
              <div className="h-6" />
              <div className="relative" style={{ height: HEIGHT }}>{hours.map((h, i) => <span key={h} className="absolute -translate-y-1/2" style={{ top: `${(i / hours.length) * 100}%` }}>{h % 12 || 12}{h < 12 ? 'a' : 'p'}</span>)}</div>
            </div>
            {days.map((d) => (
              <div key={d} className="min-w-0 flex-1">
                <div className={cx('h-6 truncate text-center text-xs font-semibold', d === todayKey() && 'text-primary')}>{dayLabel(d)}</div>
                <div className="relative rounded-lg border border-line bg-surface-muted/40" style={{ height: HEIGHT }}>
                  {hours.map((h, i) => i > 0 && <div key={h} className="absolute inset-x-0 border-t border-line/70" style={{ top: `${(i / hours.length) * 100}%` }} />)}
                  {boxes.filter((b) => b.day === d).map((b, i) => (
                    <div key={i} title={`${KIND[b.kind]?.label ?? b.kind} ${to12(b.from)} – ${to12(b.to)}${b.status !== 'confirmed' ? ' (waiting for approval)' : ''}`}
                      className={cx('absolute inset-x-0.5 overflow-hidden rounded-md border px-1 text-[10px] font-semibold leading-tight', KIND[b.kind]?.cls ?? KIND.adhoc.cls, b.status !== 'confirmed' && 'border-dashed')}
                      style={{ top: `${b.top}%`, height: `${b.height}%` }}>{KIND[b.kind]?.label}</div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <ul className="mt-4 space-y-1 text-sm" aria-label="Busy times this week">
            {boxes.length === 0 ? <li className="text-ink-soft">The room is free all week (during opening hours).</li> : [...boxes].sort((a, b) => a.day.localeCompare(b.day) || a.from.localeCompare(b.from)).map((b, i) => (
              <li key={i}><span className="font-medium">{dayLabel(b.day)}</span> · {to12(b.from)} – {to12(b.to)} · {KIND[b.kind]?.label ?? b.kind}{b.status !== 'confirmed' ? ' (waiting for approval)' : ''}</li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-3 text-xs text-ink-soft">
            {Object.values(KIND).map((k) => <span key={k.label} className="inline-flex items-center gap-1.5"><span className={cx('h-3 w-3 rounded border', k.cls)} />{k.label}</span>)}
            <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded border border-dashed border-ink-soft" />Waiting for approval</span>
          </div>
          <p className="mt-2 text-xs text-ink-soft">Shows only when the room is busy, not who booked it. Open hours: {to12(hhmm(building.opens_at))} to {to12(hhmm(building.closes_at))}.</p>
        </>
      )}
    </Dialog>
  )
}
