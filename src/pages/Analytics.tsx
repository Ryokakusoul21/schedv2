import { useMemo, useState, type ReactNode } from 'react'
import { ChartBar } from '@phosphor-icons/react'
import { useView } from '../lib/view'
import { useAccountAnalytics, useAnalytics, useDepartments, type Analytics as Data, type AnalyticsScope } from '../hooks/useStaffData'
import { Skeleton, cx } from '../components/ui'
import { Empty, InlineError, Panel } from '../components/dash'

/** Analytics per role (migration 0010); the server enforces scope, the page only chooses what to show. */

const TZ = 'Asia/Manila'
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date())
const addDays = (d: string, n: number) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10) }
const longDate = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : null)
const PRESETS = [[7, 'Last 7 days'], [30, 'Last 30 days'], [90, 'Last 90 days']] as const
const missingMigration = (e: unknown) => /analytics|account_analytics/.test((e as Error)?.message ?? '') && /function|schema cache/.test((e as Error)?.message ?? '')

/* ------------------------------------------------------------------ chart pieces */

function Kpi({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return <div className="an-kpi"><span className="an-kpi-label">{label}</span><span className="an-kpi-value">{value}</span>{sub && <span className="an-kpi-sub">{sub}</span>}</div>
}

function Bars({ rows, unit = '%', max }: { rows: { label: string; sub?: string; value: number | null }[]; unit?: string; max?: number }) {
  const top = max ?? Math.max(1, ...rows.map(r => r.value ?? 0))
  return <ul className="an-bars">{rows.map(r => <li key={r.label + (r.sub ?? '')} title={`${r.label}: ${r.value == null ? 'no data' : r.value + unit}`}>
    <span className="an-bar-label"><span>{r.label}</span>{r.sub && <small>{r.sub}</small>}</span>
    <span className="an-bar-track"><span style={{ width: `${r.value == null ? 0 : Math.max(r.value > 0 ? 2 : 0, (r.value / top) * 100)}%` }} /></span>
    <span className="an-bar-value">{r.value == null ? '—' : `${r.value}${unit}`}</span>
  </li>)}</ul>
}

function Split({ parts }: { parts: { label: string; value: number; tone: string }[] }) {
  const total = parts.reduce((a, p) => a + p.value, 0)
  return <div className="an-split">
    <div className="an-split-bar" role="img" aria-label={parts.map(p => `${p.label} ${p.value}`).join(', ')}>
      {parts.filter(p => p.value).map(p => <span key={p.label} className={`is-${p.tone}`} style={{ width: `${(100 * p.value) / total}%` }} title={`${p.label}: ${p.value}`} />)}
    </div>
    <ul className="an-legend">{parts.map(p => <li key={p.label}><span className={`an-swatch is-${p.tone}`} aria-hidden="true" />{p.label}<strong>{p.value}</strong><small>{pct(p.value, total) ?? 0}%</small></li>)}</ul>
  </div>
}

function Trend({ points }: { points: Data['trend'] }) {
  const max = Math.max(1, ...points.map(p => p.hours))
  const every = Math.ceil(points.length / 8)
  return <div className="an-trend">
    <div className="an-trend-cols" role="img" aria-label={`Booked hours per day, peak ${max} hours`}>
      {points.map(p => <span key={p.date} className="an-trend-col" tabIndex={0} aria-label={`${longDate(p.date)}: ${p.hours} hours`}>
        <span className="an-trend-bar" style={{ height: `${(p.hours / max) * 100}%` }} />
        <span className="an-tip" role="tooltip">{longDate(p.date)} · <strong>{p.hours} h</strong></span>
      </span>)}
    </div>
    <div className="an-trend-x" aria-hidden="true">{points.map((p, i) => <span key={p.date}>{i % every === 0 ? new Date(p.date + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' }) : ''}</span>)}</div>
  </div>
}

function Heatmap({ grid }: { grid: number[][] }) {
  // Show the hours that have any activity, at least 7 AM to 7 PM.
  const active = Array.from({ length: 24 }, (_, h) => grid.some(r => r[h] > 0) ? h : -1).filter(h => h >= 0)
  const from = Math.min(7, active[0] ?? 7), to = Math.max(19, active[active.length - 1] ?? 19)
  const hours = Array.from({ length: to - from + 1 }, (_, i) => from + i)
  const max = Math.max(1, ...grid.flat())
  const order = [1, 2, 3, 4, 5, 6, 0]
  return <div className="an-heat-wrap"><table className="an-heat">
    <caption className="sr-only">Bookings by weekday and start hour</caption>
    <thead><tr><th scope="col"><span className="sr-only">Day</span></th>{hours.map(h => <th key={h} scope="col">{(h - from) % 2 === 0 ? hourLabel(h) : ''}</th>)}</tr></thead>
    <tbody>{order.map(d => <tr key={d}><th scope="row">{DAYS[d]}</th>{hours.map(h => {
      const n = grid[d]?.[h] ?? 0
      return <td key={h} title={`${DAYS[d]} ${hourLabel(h)}: ${n} booking${n === 1 ? '' : 's'}`}><span style={{ opacity: n ? 0.15 + 0.85 * (n / max) : 1 }} className={cx(!n && 'is-zero')} /></td>
    })}</tr>)}</tbody>
  </table>
    <div className="an-heat-key" aria-hidden="true"><span>Fewer</span><i style={{ opacity: .2 }} /><i style={{ opacity: .5 }} /><i style={{ opacity: .8 }} /><i /><span>More</span></div>
  </div>
}

/* ------------------------------------------------------------------ sections */

function Overview({ d }: { d: Data }) {
  const noShowBase = d.no_show.released + d.no_show.checked_in
  return <section className="an-kpis" aria-label="Summary">
    <Kpi label="Utilization Rate" value={d.utilization_pct == null ? '—' : `${d.utilization_pct}%`} sub={`${d.rooms} room${d.rooms === 1 ? '' : 's'}`} />
    <Kpi label="Bookings" value={d.bookings.toLocaleString()} sub={`${d.booked_hours} hours`} />
    <Kpi label="Approval requests" value={d.approvals.requests} sub={d.approvals.median_hours == null ? undefined : `Median ${d.approvals.median_hours} hours to decide`} />
    <Kpi label="No-show rate" value={noShowBase ? `${pct(d.no_show.released, noShowBase)}%` : '—'} sub={d.no_show.walk_ins ? `${d.no_show.walk_ins} walk-ins` : undefined} />
  </section>
}

function Activity({ d }: { d: Data }) {
  return <div className="an-grid an-grid--2">
    <Panel id="an-trend" title="Booked hours per day"><Trend points={d.trend} /></Panel>
    <Panel id="an-heat" title="When rooms are booked"><Heatmap grid={d.heatmap} /></Panel>
  </div>
}

function Mix({ d }: { d: Data }) {
  return <div className="an-grid an-grid--2">
    <Panel id="an-source" title="How bookings are made"><Split parts={[
      { label: 'Form', value: d.by_source.form, tone: 'a' }, { label: 'Assistant', value: d.by_source.nlp, tone: 'b' },
      { label: 'QR walk-in', value: d.by_source.qr, tone: 'c' }, { label: 'Schedule import', value: d.by_source.schedule, tone: 'd' }]} /></Panel>
    <Panel id="an-kind" title="Booking types"><Split parts={[
      { label: 'Classes', value: d.by_kind.class, tone: 'a' }, { label: 'Events', value: d.by_kind.event, tone: 'c' }, { label: 'Ad hoc', value: d.by_kind.adhoc, tone: 'b' }]} /></Panel>
  </div>
}

function Rooms({ d, campus }: { d: Data; campus: boolean }) {
  const rooms = d.by_room.map(r => ({ label: r.code, sub: campus ? r.building : r.name, value: r.pct }))
  const least = [...d.by_room].filter(r => r.pct != null).sort((a, b) => (a.pct! - b.pct!) || a.code.localeCompare(b.code)).slice(0, 5).map(r => ({ label: r.code, sub: r.building, value: r.pct }))
  return <div className={cx('an-grid', campus ? 'an-grid--3' : 'an-grid--2')}>
    {campus && <Panel id="an-bld" title="Utilization Rate by building"><Bars rows={d.by_building.map(b => ({ label: b.name, sub: `${b.rooms} rooms`, value: b.pct }))} max={100} /></Panel>}
    <Panel id="an-room" title={campus ? 'Most-used rooms' : 'Utilization Rate by room'}><Bars rows={campus ? rooms.slice(0, 5) : rooms} max={100} /></Panel>
    {campus && <Panel id="an-least" title="Least-used rooms"><Bars rows={least} max={100} /></Panel>}
    {!campus && <Panel id="an-demand" title="Requests from other departments">{d.demand_by_department?.length
      ? <Bars rows={d.demand_by_department.map(x => ({ label: x.department, value: x.requests }))} unit="" />
      : <p className="dh-note">None in this period.</p>}</Panel>}
  </div>
}

function Approvals({ d, campus }: { d: Data; campus: boolean }) {
  const a = d.approvals
  return <div className="an-grid an-grid--2">
    <Panel id="an-appr" title="Approvals">
      <dl className="an-facts">
        <div><dt>Approved</dt><dd>{a.approved}</dd></div><div><dt>Declined</dt><dd>{a.declined}</dd></div>
        <div><dt>Pending</dt><dd>{a.pending}</dd></div><div><dt>Overdue</dt><dd className={cx(a.overdue > 0 && 'is-danger')}>{a.overdue}</dd></div>
        <div><dt>Escalated to deputy</dt><dd>{a.escalated}</dd></div><div><dt>Median time to decide</dt><dd>{a.median_hours == null ? '—' : `${a.median_hours} hours`}</dd></div>
      </dl>
    </Panel>
    {campus ? <Panel id="an-appr-dept" title="Approval turnaround by department" flush>{d.approvals_by_department?.length
      ? <div className="dh-table-wrap"><table className="dh-table"><thead><tr><th scope="col">Department</th><th scope="col" className="text-right">Requests</th><th scope="col" className="text-right">Overdue</th><th scope="col" className="text-right">Median</th></tr></thead>
        <tbody>{d.approvals_by_department.map(x => <tr key={x.department}><th scope="row">{x.department}</th><td className="text-right">{x.requests}</td><td className={cx('text-right', x.overdue > 0 && 'an-danger')}>{x.overdue}</td><td className="text-right">{x.median_hours == null ? '—' : `${x.median_hours} hours`}</td></tr>)}</tbody></table></div>
      : <p className="dh-note p-4">No approval requests in this period.</p>}</Panel>
      : <Panel id="an-ops" title="Room operations"><dl className="an-facts">
        <div><dt>Checked in</dt><dd>{d.no_show.checked_in}</dd></div><div><dt>Released as no-show</dt><dd>{d.no_show.released}</dd></div>
        <div><dt>Walk-ins</dt><dd>{d.no_show.walk_ins}</dd></div><div><dt>Cleanliness flags</dt><dd className={cx(d.flags > 0 && 'is-danger')}>{d.flags}</dd></div>
      </dl></Panel>}
  </div>
}

function Accounts() {
  const q = useAccountAnalytics(true)
  const a = q.data
  if (q.isLoading) return <Skeleton className="h-40" />
  if (q.isError) return <InlineError message={missingMigration(q.error) ? 'Database update needed: apply migration 0010_analytics.sql.' : (q.error as Error).message} onRetry={() => q.refetch()} />
  if (!a) return null
  const months = a.monthly.map(m => ({ ...m, label: new Date(m.month + '-01T00:00:00Z').toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' }) }))
  return <>
    <section className="an-kpis" aria-label="Accounts">
      <Kpi label="Active accounts" value={a.active} sub={a.inactive ? `${a.inactive} deactivated` : undefined} />
      <Kpi label="Waiting for a role" value={a.awaiting_role} />
      <Kpi label="Temporary passwords" value={a.temporary_password} sub="Not yet changed" />
      <Kpi label="Departments without a head" value={a.departments_without_head} />
    </section>
    <div className="an-grid an-grid--2">
      <Panel id="an-roles" title="Accounts by role"><Bars unit="" rows={[
        { label: 'Faculty', value: a.by_role.faculty }, { label: 'Head of Department', value: a.by_role.dept_head },
        { label: 'Registrar', value: a.by_role.registrar }, { label: 'Super Administrator', value: a.by_role.admin }]} />
        {a.multi_role > 0 && <p className="dh-note mt-3">{a.multi_role} account{a.multi_role === 1 ? ' holds' : 's hold'} more than one role.</p>}</Panel>
      <Panel id="an-months" title="New accounts and role changes · 12 months" flush>
        <div className="dh-table-wrap"><table className="dh-table"><thead><tr><th scope="col">Month</th><th scope="col" className="text-right">New accounts</th><th scope="col" className="text-right">Role changes</th></tr></thead>
          <tbody>{months.filter(m => m.new_accounts || m.role_changes).reverse().map(m => <tr key={m.month}><th scope="row">{m.label} {m.month.slice(0, 4)}</th><td className="text-right">{m.new_accounts}</td><td className="text-right">{m.role_changes}</td></tr>)}</tbody></table>
          {!months.some(m => m.new_accounts || m.role_changes) && <p className="dh-note p-4">No changes in the last 12 months.</p>}</div>
      </Panel>
    </div>
  </>
}

/* ------------------------------------------------------------------ page */

export default function Analytics() {
  const { view } = useView()
  const scope: AnalyticsScope = view === 'dept_head' ? 'department' : 'campus'
  const campus = scope === 'campus'
  const [preset, setPreset] = useState<number | 'custom'>(30)
  const [custom, setCustom] = useState({ from: addDays(today(), -29), to: today() })
  const [dept, setDept] = useState('')
  const range = useMemo(() => preset === 'custom' ? custom : { from: addDays(today(), -(preset - 1)), to: today() }, [preset, custom])
  const valid = range.from <= range.to
  const q = useAnalytics(range.from, range.to, scope, campus && dept ? dept : null)
  const depts = useDepartments()
  const d = valid ? q.data : undefined

  return <div className="an">
    <header className="an-head">
      <div><h1>Analytics</h1><p>{campus ? 'Campus' : 'Your department'} · {longDate(range.from)} to {longDate(range.to)}</p></div>
      <div className="an-filters">
        <div className="bd-seg" role="group" aria-label="Period">
          {PRESETS.map(([n, l]) => <button key={n} aria-pressed={preset === n} onClick={() => setPreset(n)}>{l}</button>)}
          <button aria-pressed={preset === 'custom'} onClick={() => setPreset('custom')}>Custom</button>
        </div>
        {preset === 'custom' && <span className="an-dates">
          <input type="date" aria-label="From" value={custom.from} max={custom.to} onChange={e => setCustom(c => ({ ...c, from: e.target.value }))} />
          <span aria-hidden="true">to</span>
          <input type="date" aria-label="To" value={custom.to} min={custom.from} onChange={e => setCustom(c => ({ ...c, to: e.target.value }))} />
        </span>}
        {campus && view === 'registrar' && <select className="bd-select" aria-label="Department" value={dept} onChange={e => setDept(e.target.value)}>
          <option value="">All departments</option>{depts.data?.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>}
      </div>
    </header>

    {view === 'admin' && <><h2 className="an-section">Accounts</h2><Accounts /><h2 className="an-section">Campus bookings</h2></>}

    {!valid ? <InlineError message="The start date must be on or before the end date." onRetry={() => setPreset(30)} />
      : q.isLoading ? <div className="space-y-4"><Skeleton className="h-28" /><Skeleton className="h-64" /></div>
      : q.isError ? <InlineError message={missingMigration(q.error) ? 'Database update needed: apply migration 0010_analytics.sql.' : (q.error as Error).message} onRetry={() => q.refetch()} />
      : d && <>
        <Overview d={d} />
        {d.bookings === 0
          ? <div className="dh-panel p-4"><Empty icon={<ChartBar size={18} />} title="No bookings in this period">Choose a longer period, or check back after rooms are used.</Empty></div>
          : <>
            <Activity d={d} />
            {view !== 'admin' && <Rooms d={d} campus={campus} />}
            <Mix d={d} />
            {view !== 'admin' && <Approvals d={d} campus={campus} />}
            {campus && view === 'registrar' && d.waitlist > 0 && <p className="dh-note">{d.waitlist} waitlist request{d.waitlist === 1 ? '' : 's'} in this period: demand the free rooms didn't meet.</p>}
          </>}
      </>}
  </div>
}
