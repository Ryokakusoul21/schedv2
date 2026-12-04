import { useMutation } from '@tanstack/react-query'
import { callFunction } from '../lib/functions'
import { useMemo, useState, type ReactNode } from 'react'
import { ArrowClockwise, ChartBar, Sparkle } from '@phosphor-icons/react'
import { useView } from '../lib/view'
import { useAccountAnalytics, useAnalytics, useBuildings, useCalendar, useDepartmentOperationsAnalytics, useDepartments, type Analytics as Data, type AnalyticsScope, type DepartmentOperationsAnalytics } from '../hooks/useStaffData'
import { Skeleton, cx } from '../components/ui'
import { Empty, InlineError, Panel } from '../components/dash'
import { useRegistrarCopilotContext } from '../components/RegistrarOperationsCopilot'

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
  const noShowRate = d.bookings > 0 && noShowBase > 0 ? `${pct(d.no_show.released, noShowBase)}%` : '—'
  const noShowDetail = d.bookings === 0
    ? (noShowBase ? `${d.no_show.released} no-show release${d.no_show.released === 1 ? '' : 's'}; rate unavailable` : 'No bookings to measure')
    : noShowBase ? `${d.no_show.released} of ${noShowBase} outcomes` : 'No completed outcomes'
  return <section className="an-kpis" aria-label="Summary">
    <Kpi label="Utilization Rate" value={d.utilization_pct == null ? '—' : `${d.utilization_pct}%`} sub={`${d.rooms} room${d.rooms === 1 ? '' : 's'}`} />
    <Kpi label="Bookings" value={d.bookings.toLocaleString()} sub={`${d.booked_hours} hours`} />
    <Kpi label="Approval requests" value={d.approvals.requests} sub={d.approvals.median_hours == null ? undefined : `Median ${d.approvals.median_hours} hours to decide`} />
    <Kpi label="No-show rate" value={noShowRate} sub={noShowDetail} />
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

function UsageTable({ rows, empty }: { rows: { name: string; detail?: string; rooms: number; booked_hours: number; available_hours: number; pct: number | null }[]; empty: string }) {
  return rows.length ? <><div className="dh-table-wrap"><table className="dh-table"><thead><tr>
    <th scope="col">Room group</th><th scope="col" className="text-right">Rooms</th><th scope="col" className="text-right">Booked hours</th><th scope="col" className="text-right">Available hours</th><th scope="col" className="text-right">Utilization</th>
  </tr></thead><tbody>{rows.map((r) => <tr key={r.name}>
    <th scope="row">{r.name}{r.detail && <small className="block font-normal text-ink-soft">{r.detail}</small>}</th>
    <td className="text-right">{r.rooms}</td><td className="text-right">{r.booked_hours}</td><td className="text-right">{r.available_hours}</td><td className="text-right">{r.pct == null ? '—' : `${r.pct}%`}</td>
  </tr>)}</tbody></table></div><p className="dh-note px-4 pb-3">Hours are based on elapsed dates and configured building open hours.</p></> : <p className="dh-note p-4">{empty}</p>
}

function RoomRankingTable({ rows, empty }: { rows: Data['by_room']; empty: string }) {
  return rows.length ? <><div className="dh-table-wrap"><table className="dh-table"><thead><tr>
    <th scope="col">Room</th><th scope="col">Building</th><th scope="col" className="text-right">Bookings</th><th scope="col" className="text-right">Booked hours</th><th scope="col" className="text-right">Available hours</th><th scope="col" className="text-right">Utilization</th>
  </tr></thead><tbody>{rows.map((r) => <tr key={r.code}>
    <th scope="row">{r.code} · {r.name}</th><td>{r.building}</td><td className="text-right">{r.bookings}</td><td className="text-right">{r.booked_hours}</td><td className="text-right">{r.available_hours}</td><td className="text-right">{r.pct == null ? '—' : `${r.pct}%`}</td>
  </tr>)}</tbody></table></div><p className="dh-note px-4 pb-3">Hours are based on elapsed dates and configured building open hours.</p></> : <p className="dh-note p-4">{empty}</p>
}

function Rooms({ d, campus }: { d: Data; campus: boolean }) {
  if (campus) {
    const mostUsed = d.bookings > 0 ? d.by_room.slice(0, 5) : []
    const leastUsed = d.bookings > 0 ? [...d.by_room].filter(r => r.pct != null).sort((a, b) => (a.pct! - b.pct!) || a.code.localeCompare(b.code)).slice(0, 5) : []
    return <>
      <div className="an-grid an-grid--2">
        <Panel id="an-bld" title="Utilization by building"><UsageTable rows={d.by_building.map((r) => ({ name: r.name, rooms: r.rooms, booked_hours: r.booked_hours, available_hours: r.available_hours, pct: r.pct }))} empty="No active rooms match these filters." /></Panel>
        <Panel id="an-dept-util" title="Utilization by department"><UsageTable rows={d.utilization_by_department.map((r) => ({ name: r.department, rooms: r.rooms, booked_hours: r.booked_hours, available_hours: r.available_hours, pct: r.pct }))} empty="No active rooms match these filters." /></Panel>
      </div>
      <div className="an-grid an-grid--2">
        <Panel id="an-room" title="Most-used rooms"><RoomRankingTable rows={mostUsed} empty={d.rooms ? 'No completed bookings for this selection.' : 'No active rooms match these filters.'} /></Panel>
        <Panel id="an-least" title="Least-used rooms"><RoomRankingTable rows={leastUsed} empty={d.rooms ? 'No completed bookings for this selection.' : 'No active rooms match these filters.'} /></Panel>
      </div>
    </>
  }
  const rooms = d.by_room.map(r => ({ label: r.code, sub: campus ? r.building : r.name, value: r.pct }))
  const least = [...d.by_room].filter(r => r.pct != null).sort((a, b) => (a.pct! - b.pct!) || a.code.localeCompare(b.code)).slice(0, 5).map(r => ({ label: r.code, sub: campus ? r.building : r.name, value: r.pct }))
  return <div className="an-grid an-grid--2">
    <Panel id="an-room" title="Most-used rooms"><Bars rows={rooms.slice(0, 5)} max={100} /></Panel>
    <Panel id="an-least" title="Least-used rooms"><Bars rows={least} max={100} /></Panel>
  </div>
}

function RoomBookingMix({ data, analytics }: { data: DepartmentOperationsAnalytics; analytics: Data }) {
  const utilization = new Map(analytics.by_room.map(r => [r.code, r.pct]))
  return <Panel id="an-room-mix" title="Scheduled class hours and other bookings" flush>
    <div className="dh-table-wrap"><table className="dh-table"><thead><tr>
      <th scope="col">Room</th><th scope="col" className="text-right">Class hours</th><th scope="col" className="text-right">Other booking hours</th><th scope="col" className="text-right">Bookings</th><th scope="col" className="text-right">Utilization Rate</th>
    </tr></thead><tbody>{data.rooms.map(r => <tr key={r.id}>
      <th scope="row">{r.code} · {r.name}</th><td className="text-right">{Number(r.class_hours).toLocaleString(undefined, { maximumFractionDigits: 1 })}</td><td className="text-right">{Number(r.other_hours).toLocaleString(undefined, { maximumFractionDigits: 1 })}</td><td className="text-right">{r.bookings}</td><td className="text-right">{utilization.get(r.code) == null ? '—' : `${utilization.get(r.code)}%`}</td>
    </tr>)}</tbody></table>
      {!data.rooms.length && <p className="dh-note p-4">No active department rooms to report.</p>}
    </div>
  </Panel>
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
    {campus ? <Panel id="an-appr-dept" title="Approval outcomes by department" flush>{d.approvals_by_department?.length
      ? <div className="dh-table-wrap"><table className="dh-table"><thead><tr><th scope="col">Department</th><th scope="col" className="text-right">Requests</th><th scope="col" className="text-right">Pending</th><th scope="col" className="text-right">Approved</th><th scope="col" className="text-right">Declined</th><th scope="col" className="text-right">Overdue</th><th scope="col" className="text-right">Median time</th></tr></thead>
        <tbody>{d.approvals_by_department.map(x => <tr key={x.department}><th scope="row">{x.department}</th><td className="text-right">{x.requests}</td><td className="text-right">{x.pending}</td><td className="text-right">{x.approved}</td><td className="text-right">{x.declined}</td><td className={cx('text-right', x.overdue > 0 && 'an-danger')}>{x.overdue}</td><td className="text-right">{x.median_hours == null ? '—' : `${x.median_hours} hours`}</td></tr>)}</tbody></table></div>
      : <p className="dh-note p-4">No approval requests in this period.</p>}</Panel>
      : <Panel id="an-ops" title="Room operations"><dl className="an-facts">
        <div><dt>Checked in</dt><dd>{d.no_show.checked_in}</dd></div><div><dt>Released as no-show</dt><dd>{d.no_show.released}</dd></div>
        <div><dt>Walk-ins</dt><dd>{d.no_show.walk_ins}</dd></div><div><dt>Cleanliness flags</dt><dd className={cx(d.flags > 0 && 'is-danger')}>{d.flags}</dd></div>
      </dl></Panel>}
    {!campus && <Panel id="an-demand" title="Requests from other departments">{d.demand_by_department?.length
      ? <Bars rows={d.demand_by_department.map(x => ({ label: x.department, value: x.requests }))} unit="" />
      : <p className="dh-note">None in this period.</p>}</Panel>}
  </div>
}

function Accounts() {
  const q = useAccountAnalytics(true)
  const a = q.data
  if (q.isLoading) return <Skeleton className="h-40" />
  if (q.isError) return <InlineError message={missingMigration(q.error) ? 'Database update needed: apply the analytics migrations.' : (q.error as Error).message} onRetry={() => q.refetch()} />
  if (!a) return null
  const months = a.monthly.map(m => ({ ...m, label: new Date(m.month + '-01T00:00:00Z').toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' }) }))
  return <>
    <section className="an-kpis" aria-label="Accounts">
      <Kpi label="Active accounts" value={a.active} sub={a.inactive ? `${a.inactive} deactivated` : undefined} />
      <Kpi label="Waiting for a role" value={a.awaiting_role} />
      <Kpi label="Awaiting setup" value={a.temporary_password} sub="Password not chosen yet" />
      <Kpi label="Departments without a head" value={a.departments_without_head} />
    </section>
    <div className="an-grid an-grid--2">
      <Panel id="an-account-email" title="Account email delivery">
        <p className="mb-3 text-sm text-ink-soft">{a.email_delivery.delivered > 0 ? `Confirmed delivery rate ${a.email_delivery.success_rate}%` : a.email_delivery.total > 0 ? `Accepted by provider ${a.email_delivery.sent + a.email_delivery.delivered} of ${a.email_delivery.total}` : 'No emails sent yet'}</p>
        <dl className="an-facts">
          <div><dt>Delivered</dt><dd>{a.email_delivery.delivered}</dd></div><div><dt>Sent</dt><dd>{a.email_delivery.sent}</dd></div>
          <div><dt>Pending</dt><dd>{a.email_delivery.pending}</dd></div><div><dt>Failed</dt><dd className={cx(a.email_delivery.failed > 0 && 'is-danger')}>{a.email_delivery.failed}</dd></div>
        </dl>
        <p className="mt-3 text-xs text-ink-soft">Sent means accepted by the provider. Delivered requires a provider confirmation.</p>
      </Panel>
      <Panel id="an-account-email-dept" title="Account email by department" flush>
        {a.email_delivery.by_department.length ? <div className="dh-table-wrap"><table className="dh-table"><thead><tr><th scope="col">Department</th><th scope="col" className="text-right">Delivered</th><th scope="col" className="text-right">Sent</th><th scope="col" className="text-right">Pending</th><th scope="col" className="text-right">Failed</th><th scope="col" className="text-right">Rate</th></tr></thead>
          <tbody>{a.email_delivery.by_department.map(x=><tr key={x.department}><th scope="row">{x.department}</th><td className="text-right">{x.delivered}</td><td className="text-right">{x.sent}</td><td className="text-right">{x.pending}</td><td className={cx('text-right',x.failed>0&&'an-danger')}>{x.failed}</td><td className="text-right">{x.success_rate==null?'—':`${x.success_rate}%`}</td></tr>)}</tbody></table></div>
          : <p className="dh-note p-4">No account email attempts yet.</p>}
      </Panel>
    </div>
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

function BookingInsights({ d, department, building }: { d: Data; department: string | null; building: string | null }) {
  const summary = useMutation({ mutationFn: () => callFunction<{ summary: string }>('analytics-summary',
    { from: d.from, to: d.to, scope: d.scope, department, building }) })
  const history = d.trend.filter(row => row.date < today()).slice(-28)
  const demand = history.length >= 14 && history.some(row => row.hours > 0)
    ? Math.round(7 * history.reduce((sum, row) => sum + row.hours, 0) / history.length) : null
  const observed = d.no_show.released + d.no_show.checked_in
  const risk = observed >= 20 && d.to <= today() ? Math.round(100 * d.no_show.released / observed) : null
  return <section className="an-outlook" aria-label="Booking outlook">
    <header className="an-outlook-head">
      <div><h2>Booking outlook</h2><p>{d.scope === 'department' ? 'Your department' : 'Campus'} · {longDate(d.from)} to {longDate(d.to)}</p></div>
      <ChartBar size={22} weight="duotone" aria-hidden="true" />
    </header>
    <div className="an-outlook-grid">
      <article className="an-outlook-metric">
        <span className="an-outlook-label">Demand forecast</span>
        {demand === null ? <>
          <strong className="an-outlook-empty">Not ready yet</strong>
          <p>{history.length < 14 ? `Needs 14 complete days · ${history.length} available` : `No booking activity in the last ${history.length} complete days`}</p>
        </> : <>
          <strong className="an-outlook-value">{demand}<small> h / week</small></strong>
          <p>Based on {history.length} complete days of booking history.</p>
        </>}
      </article>
      <article className="an-outlook-metric">
        <span className="an-outlook-label">No-show estimate</span>
        {risk === null ? <>
          <strong className="an-outlook-empty">Not ready yet</strong>
          <p>{d.to > today() ? 'Choose a completed date range to estimate no-shows.' : `Needs 20 completed outcomes · ${observed} recorded`}</p>
        </> : <>
          <strong className="an-outlook-value">{risk}<small>%</small></strong>
          <p>{observed} completed booking outcomes in this period.</p>
        </>}
      </article>
    </div>
    <div className="an-outlook-ai">
      <div className="an-outlook-ai-head">
        <span className="an-outlook-ai-icon"><Sparkle size={18} weight="fill" /></span>
        <span><strong>AI insight</strong><small>A short summary of the selected analytics period</small></span>
        <button className="an-ai-button" disabled={summary.isPending} onClick={() => summary.mutate()}>
          {summary.isPending ? <><ArrowClockwise className="an-spin" size={17} /> Preparing</> : <><Sparkle size={17} /> Generate summary</>}
        </button>
      </div>
      {summary.data && <p className="an-outlook-summary" role="status">{summary.data.summary}</p>}
      {summary.isError && <div className="an-outlook-error" role="alert"><span>AI summary unavailable. The forecast and booking figures remain available.</span><button onClick={() => summary.mutate()}>Try again</button></div>}
    </div>
  </section>
}

function FacultyActivity({ data }: { data: DepartmentOperationsAnalytics }) {
  const [search, setSearch] = useState('')
  const faculty = data.faculty.filter(p => p.name.toLowerCase().includes(search.trim().toLowerCase()))
  return <Panel id="an-faculty" title="Faculty activity" flush>
    <div className="an-faculty-summary"><span>{data.active_count} active</span><span>{data.inactive_count} inactive</span><span>{data.faculty_count} total</span></div>
    <label className="an-faculty-search"><span className="sr-only">Search Faculty</span><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search Faculty" /></label>
    <div className="dh-table-wrap"><table className="dh-table"><thead><tr>
      <th scope="col">Faculty</th><th scope="col">Status</th><th scope="col" className="text-right">Bookings</th><th scope="col" className="text-right">Classes</th><th scope="col" className="text-right">Booked hours</th>
    </tr></thead><tbody>{faculty.map(p => <tr key={p.id}>
      <th scope="row">{p.name}</th><td>{p.active ? 'Active' : 'Inactive'}</td><td className="text-right">{p.bookings}</td><td className="text-right">{p.classes}</td><td className="text-right">{Number(p.booked_hours).toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
    </tr>)}</tbody></table>
      {!faculty.length && <p className="dh-note p-4">{data.faculty.length ? 'No Faculty match this search.' : 'No Faculty accounts are assigned to this department.'}</p>}
    </div>
  </Panel>
}

function DepartmentSchedule({ data }: { data: DepartmentOperationsAnalytics }) {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
  return <Panel id="an-schedule" title="Confirmed classes by day">
    <Kpi label="Class sessions" value={data.schedule.confirmed_classes.toLocaleString()} />
    <Bars rows={data.schedule.by_day.map(row => ({ label: days[row.day], value: row.classes }))} unit="" />
  </Panel>
}

export default function Analytics() {
  const { view } = useView()
  const scope: AnalyticsScope = view === 'dept_head' ? 'department' : 'campus'
  const campus = scope === 'campus'
  const [preset, setPreset] = useState<number | 'custom'>(30)
  const [custom, setCustom] = useState({ from: addDays(today(), -29), to: today() })
  const [dept, setDept] = useState('')
  const [building, setBuilding] = useState('')
  const [term, setTerm] = useState('')
  const range = useMemo(() => preset === 'custom' ? custom : { from: addDays(today(), -(preset - 1)), to: today() }, [preset, custom])
  const calendar = useCalendar(view === 'dept_head')
  const terms = calendar.data?.filter(x => x.kind === 'semester') ?? []
  const selectedTerm = terms.find(x => x.id === term)
  const effectiveRange = selectedTerm ? {
    from: range.from > selectedTerm.start_date ? range.from : selectedTerm.start_date,
    to: range.to < selectedTerm.end_date ? range.to : selectedTerm.end_date,
  } : range
  const valid = effectiveRange.from <= effectiveRange.to
  const q = useAnalytics(effectiveRange.from, effectiveRange.to, scope, campus && dept ? dept : null, view === 'registrar' && building ? building : null, valid)
  const operations = useDepartmentOperationsAnalytics(effectiveRange.from, effectiveRange.to, view === 'dept_head' && valid)
  const depts = useDepartments()
  const buildings = useBuildings(view === 'registrar')
  const d = valid ? q.data : undefined
  useRegistrarCopilotContext(view === 'registrar' ? { analytics: d, period: effectiveRange, building: building || null, department: dept || null } : {})

  return <div className="an">
    <header className="an-head">
      <div><h1>Analytics</h1><p>{campus ? 'Campus' : operations.data?.department ?? 'Your department'} · {longDate(effectiveRange.from)} to {longDate(effectiveRange.to)}</p></div>
      <div className="an-filters">
        {view === 'dept_head' && <select className="bd-select" aria-label="Academic term" value={term} onChange={e => {
          const id = e.target.value
          setTerm(id)
          const picked = terms.find(x => x.id === id)
          if (picked) { setPreset('custom'); setCustom({ from: picked.start_date, to: picked.end_date }) }
          else setPreset(30)
        }}>
          <option value="">All terms</option>{terms.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
        </select>}
        {view === 'dept_head' && selectedTerm && <span className="an-term-note">Filtered to the term dates</span>}
        <div className="bd-seg" role="group" aria-label="Period">
          {PRESETS.map(([n, l]) => <button key={n} aria-pressed={preset === n} onClick={() => setPreset(n)}>{l}</button>)}
          <button aria-pressed={preset === 'custom'} onClick={() => setPreset('custom')}>Custom</button>
        </div>
        {preset === 'custom' && <span className="an-dates">
          <input type="date" aria-label="From" value={custom.from} max={custom.to} onChange={e => setCustom(c => ({ ...c, from: e.target.value }))} />
          <span aria-hidden="true">to</span>
          <input type="date" aria-label="To" value={custom.to} min={custom.from} onChange={e => setCustom(c => ({ ...c, to: e.target.value }))} />
        </span>}
        {view === 'registrar' && <>
          <select className="bd-select" aria-label="Building" value={building} onChange={e => setBuilding(e.target.value)}>
            <option value="">All buildings</option>{buildings.data?.filter(x => x.active).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
          <select className="bd-select" aria-label="Department" value={dept} onChange={e => setDept(e.target.value)}>
            <option value="">All departments</option>{depts.data?.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </>}
      </div>
    </header>

    {view === 'admin' && <><h2 className="an-section">Accounts</h2><Accounts /><h2 className="an-section">Campus bookings</h2></>}

    {!valid ? <InlineError message={range.from > range.to ? 'The start date must be on or before the end date.' : 'This date range does not overlap the selected term.'} onRetry={() => { setTerm(''); setPreset(30) }} />
      : q.isLoading ? <div className="space-y-4"><Skeleton className="h-28" /><Skeleton className="h-64" /></div>
      : q.isError ? <InlineError message={missingMigration(q.error) ? 'Database update needed: apply the analytics migrations.' : (q.error as Error).message} onRetry={() => q.refetch()} />
      : d && <>
        <Overview d={d} />
        {d.bookings > 0 && <BookingInsights key={JSON.stringify([scope,effectiveRange.from,effectiveRange.to,dept,building])} d={d} department={campus && dept ? dept : null} building={view === 'registrar' && building ? building : null} />}
        {d.bookings === 0 && <div className="dh-panel p-4"><Empty icon={<ChartBar size={18} />} title="No bookings in this period">Room capacity and approval summaries are still shown below.</Empty></div>}
        {view === 'dept_head' && <>
          <h2 className="an-section">Faculty</h2>
          {operations.isLoading ? <Skeleton className="h-48" /> : operations.isError
            ? <InlineError message={(operations.error as Error).message} onRetry={() => operations.refetch()} />
            : operations.data && <FacultyActivity data={operations.data} />}
          <h2 className="an-section">Schedule</h2>
          {operations.data && <DepartmentSchedule data={operations.data} />}
          <Activity d={d} />
          <h2 className="an-section">Rooms</h2>
          <Rooms d={d} campus={false} />
          {operations.data && <RoomBookingMix data={operations.data} analytics={d} />}
          <h2 className="an-section">Requests</h2>
          <Approvals d={d} campus={false} />
        </>}
        {view === 'registrar' && <>
          {d.bookings > 0 && <><h2 className="an-section">Demand patterns</h2><Activity d={d} /><Mix d={d} /></>}
          <h2 className="an-section">Room and building use</h2><Rooms d={d} campus />
          <h2 className="an-section">Approval operations</h2><Approvals d={d} campus />
          {d.waitlist > 0 && <p className="dh-note">{d.waitlist} waitlist request{d.waitlist === 1 ? '' : 's'} in this period: demand the free rooms didn't meet.</p>}
        </>}
        {view === 'admin' && d.bookings > 0 && <><Activity d={d} /><Mix d={d} /></>}
      </>}
  </div>
}
