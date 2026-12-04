import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CaretLeft, CaretRight, CalendarDots } from '@phosphor-icons/react'
import { useDepartmentSchedules, useDepartmentTimetable, type DeptSchedule } from '../hooks/useStaffData'
import { Dialog } from './Dialog'
import { Skeleton, cx } from './ui'
import { Empty, InlineError, Pill } from './dash'

/** Registrar: each department's class schedule this week (migration 0011). */

const TZ = 'Asia/Manila'
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const todayKey = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date())
const addDays = (d: string, n: number) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10) }
const mondayOf = (d: string) => { const dow = new Date(d + 'T00:00:00Z').getUTCDay(); return addDays(d, -((dow + 6) % 7)) }
const longDay = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' })
const time = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ })
const localDay = (iso: string) => (new Date(new Date(iso).toLocaleString('en-US', { timeZone: TZ })).getDay() + 6) % 7
const missing = (e: unknown) => /department_(schedules|timetable)/.test((e as Error)?.message ?? '')

const hrs = (n: number) => `${n % 1 ? n.toFixed(1) : n} ${n === 1 ? 'hour' : 'hours'}`
const band = (p: number) => (p >= 85 ? 'is-full' : p < 15 ? 'is-low' : '')

function DeptCard({ d, onOpen }: { d: DeptSchedule; onOpen: () => void }) {
  const pct = d.utilization_pct
  const imported = !!d.last_import
  const tip = d.hours_by_day?.slice(0, 6).map((h, i) => `${DAYS[i]} ${hrs(h)}`).join(' · ')
  return <button type="button" className="ds-card" onClick={onOpen} aria-label={`Open ${d.name} timetable`}>
    <span className="ds-card-name">{d.name}</span>
    {!d.head && <Pill tone="danger">No head department</Pill>}
    <span className="ds-card-status"><span className={cx('dh-dot', imported ? 'is-success' : 'is-warning')} aria-hidden="true" />
      {imported ? `Imported ${new Date(d.last_import!).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: TZ })}` : 'Not imported'}</span>
    {(!!d.classes_week || !!d.rooms) && <span className="ds-card-figures">
      {!!d.classes_week && <span><strong>{d.classes_week}</strong> class{d.classes_week === 1 ? '' : 'es'}</span>}
      {!!d.rooms && <span><strong>{d.rooms}</strong> room{d.rooms === 1 ? '' : 's'}</span>}</span>}
    {pct != null && !!d.rooms && <span className="ds-util" title={tip}>
      <span className="ds-util-label">Utilization Rate</span>
      <span className="ds-util-track" role="progressbar" aria-label="Utilization Rate" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <span className={cx('ds-util-fill', band(pct))} style={{ width: `${Math.max(pct, 2)}%` }} /></span>
      <strong>{pct}%</strong></span>}
    <ArrowRight size={14} className="ds-card-go" aria-hidden="true" />
  </button>
}

function TimetableModal({ dept, initialWeek, onClose }: { dept: DeptSchedule; initialWeek: string; onClose: () => void }) {
  const [week, setWeek] = useState(initialWeek)
  const q = useDepartmentTimetable(dept.id, week)
  const rows = useMemo(() => {
    const byRoom = new Map<string, { name: string; cells: { title: string; start: string; end: string; pending: boolean }[][] }>()
    for (const c of q.data ?? []) {
      const r = byRoom.get(c.room_code) ?? { name: c.room_name, cells: Array.from({ length: 7 }, () => []) }
      r.cells[localDay(c.starts)].push({ title: c.title, start: time(c.starts), end: time(c.ends), pending: c.status === 'pending' })
      byRoom.set(c.room_code, r)
    }
    return [...byRoom.entries()]
  }, [q.data])
  const showSunday = rows.some(([, r]) => r.cells[6].length)
  const days = showSunday ? 7 : 6

  return <Dialog title={`${dept.name} timetable`} onClose={onClose} wide>
    <div className="ds-modal-bar">
      <button type="button" className="ds-nav" onClick={() => setWeek(addDays(week, -7))} aria-label="Previous week"><CaretLeft size={16} /></button>
      <span className="ds-range">{longDay(week)} to {longDay(addDays(week, days - 1))}</span>
      <button type="button" className="ds-nav" onClick={() => setWeek(addDays(week, 7))} aria-label="Next week"><CaretRight size={16} /></button>
      {week !== mondayOf(todayKey()) && <button type="button" className="dh-link" onClick={() => setWeek(mondayOf(todayKey()))}>This week</button>}
    </div>
    {q.isLoading ? <Skeleton className="h-48" />
      : q.isError ? <InlineError message={missing(q.error) ? 'Database update needed: apply migration 0011_department_schedules.sql.' : (q.error as Error).message} onRetry={() => q.refetch()} />
      : !rows.length ? <Empty icon={<CalendarDots size={18} />} title="No classes this week" />
      : <div className="ds-grid-wrap"><table className="ds-grid">
        <caption className="sr-only">{dept.name} classes by room and day</caption>
        <thead><tr><th scope="col">Room</th>{DAYS.slice(0, days).map((d, i) => <th key={d} scope="col">{d}<small>{longDay(addDays(week, i))}</small></th>)}</tr></thead>
        <tbody>{rows.map(([code, r]) => <tr key={code}>
          <th scope="row"><strong>{code}</strong><small>{r.name}</small></th>
          {r.cells.slice(0, days).map((cell, i) => <td key={i}>{cell.map((c, j) => <div key={j} className={cx('ds-class', c.pending && 'is-pending')}>
            <span className="ds-class-time">{c.start} – {c.end}</span><span className="ds-class-title">{c.title}</span>{c.pending && <span className="ds-class-note">Needs approval</span>}
          </div>)}</td>)}
        </tr>)}</tbody>
      </table></div>}
  </Dialog>
}

export function DepartmentSchedules() {
  const week = mondayOf(todayKey())
  const q = useDepartmentSchedules(week)
  const [open, setOpen] = useState<DeptSchedule | null>(null)
  const all = q.data ?? []
  const active = all.filter((d) => d.last_import || d.classes_week).sort((a, b) => (b.utilization_pct ?? -1) - (a.utilization_pct ?? -1) || a.name.localeCompare(b.name))
  const idle = all.filter((d) => !d.last_import && !d.classes_week)
  const noHead = all.filter((d) => !d.head).length
  return <section className="ds" aria-labelledby="ds-title">
    <header className="ds-section-head">
      <h2 id="ds-title">Department schedules</h2>
      <span className="ds-sub">Week of {longDay(week)}</span>
    </header>
    {q.isLoading ? <Skeleton className="h-32" />
      : q.isError ? <InlineError message={missing(q.error) ? 'Database update needed: apply migration 0011_department_schedules.sql.' : (q.error as Error).message} onRetry={() => q.refetch()} />
      : !all.length ? <div className="dh-panel p-4"><Empty icon={<CalendarDots size={18} />} title="No departments yet" /></div>
      : <div className="ds-panel">
        <p className="ds-summary"><strong>{active.length} of {all.length}</strong> imported
          {!!idle.length && <span className="is-warning">{idle.length} not imported</span>}
          {!!noHead && <span className="is-danger">{noHead} without a head</span>}
          <Link to="/departments" className="dh-link">Departments<ArrowRight size={12} aria-hidden="true" /></Link></p>
        <div className="ds-cards">{[...active, ...idle].map((d) => <DeptCard key={d.id} d={d} onOpen={() => setOpen(d)} />)}</div>
      </div>}
    {open && <TimetableModal dept={open} initialWeek={week} onClose={() => setOpen(null)} />}
  </section>
}
