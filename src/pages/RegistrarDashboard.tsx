import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight, Buildings, ChartBar, CheckCircle, DoorOpen,
  ShareNetwork, UsersThree,
} from '@phosphor-icons/react'
import { useBuildings, useDepartments, useRegistrarDash, useRoomList, useRoomUtilization, type Building, type Room } from '../hooks/useStaffData'
import { DashboardFrame } from '../components/DashboardFrame'
import { DepartmentSchedules } from '../components/DepartmentSchedules'
import { useRoomsNow } from '../hooks/useData'
import { Skeleton, cx } from '../components/ui'
import { Empty, InlineError, Panel, Pill, type Tone } from '../components/dash'
import { activityTotal, facilityIssues, leastUsedRooms, occupancySummary, validPercent } from '../lib/overview'

const errMsg = (e: unknown) => (e as Error)?.message ?? 'Unknown error'
const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`
const hourLong = (h: number) => `${h % 12 || 12}:00 ${h < 12 ? 'AM' : 'PM'}`

/* ------------------------------------------------------------------ small pieces */

function Meter({ value, label, tone }: { value: number; label: string; tone?: 'low' | 'high' }) {
  return <span className="rg-meter" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
    <span className={cx(tone && `is-${tone}`)} style={{ width: `${Math.max(value, value > 0 ? 2 : 0)}%` }} />
  </span>
}

function Stat({ to, icon, label, value, note }: { to: string; icon: ReactNode; label: string; value: ReactNode; note: string }) {
  return <Link to={to} className="dh-stat">
    <span className="dh-stat-label"><span className="dh-stat-icon" aria-hidden="true">{icon}</span>{label}</span>
    <span className="dh-stat-value">{value}</span>
    {note && <span className="dh-stat-note">{note}</span>}
    <ArrowRight size={14} className="dh-stat-arrow" aria-hidden="true" />
  </Link>
}

/* ------------------------------------------------------------------ peak hours */

function PeakHours({ hours }: { hours: number[] }) {
  // Show the operating window that actually has data, padded by an hour, minimum 7am–7pm.
  const active = hours.map((v, i) => (v > 0 ? i : -1)).filter(i => i >= 0)
  const from = Math.max(0, Math.min(7, (active[0] ?? 7) - 1)), to = Math.min(23, Math.max(19, (active[active.length - 1] ?? 19) + 1))
  const range = Array.from({ length: to - from + 1 }, (_, i) => from + i)
  const max = Math.max(...hours)
  const peaks = hours.map((v, i) => (v === max ? i : -1)).filter(i => i >= 0)
  const total = hours.reduce((a, b) => a + b, 0)
  const ticks = [max, Math.round(max / 2), 0]
  return <div className="rg-peak">
    <dl className="rg-peak-summary">
      <div><dt>Busiest start {peaks.length > 1 ? 'hours' : 'hour'}</dt><dd>{peaks.length > 3 ? `${peaks.length} hours tied` : peaks.map(hourLong).join(', ')}</dd></div>
      <div><dt>Bookings starting at peak</dt><dd>{max}</dd></div>
      <div><dt>Bookings counted</dt><dd>{total}</dd></div>
    </dl>
    <div className="rg-chart" role="img" aria-label={`Bookings by start hour, last 30 days. Peak: ${peaks.map(hourLong).join(', ')} with ${max} bookings.`}>
      <div className="rg-chart-y" aria-hidden="true">{ticks.map((t, i) => <span key={i}>{t}</span>)}</div>
      <div className="rg-chart-plot">
        <div className="rg-chart-grid" aria-hidden="true"><span /><span /><span /></div>
        <div className="rg-chart-cols">{range.map(h => <div key={h} className={cx('rg-col', h < (from + to) / 2 && 'is-start')} tabIndex={0} aria-label={`${hourLong(h)}: ${hours[h]} bookings`}>
          <span className={cx('rg-col-bar', peaks.includes(h) && 'is-peak', hours[h] === 0 && 'is-zero')} style={{ height: max ? `${(hours[h] / max) * 100}%` : 0 }} />
          <span className="rg-tip" role="tooltip">{hourLong(h)} · <strong>{hours[h]}</strong> booking{hours[h] === 1 ? '' : 's'}</span>
        </div>)}</div>
        <div className="rg-chart-x" aria-hidden="true">{range.map(h => <span key={h}>{(h - from) % 3 === 0 ? hourLabel(h) : ''}</span>)}</div>
      </div>
    </div>
  </div>
}

/* ------------------------------------------------------------------ page */

type Order = 'most' | 'least' | 'name'

export default function RegistrarDashboard() {
  const q = useRegistrarDash(), buildings = useBuildings(), rooms = useRoomList(), departments = useDepartments(), utilization = useRoomUtilization(60_000), live = useRoomsNow()
  const [order, setOrder] = useState<Order>('most')
  const d = q.data
  const bs = useMemo(() => (buildings.data ?? []).filter(b => b.active), [buildings.data])
  const rs = useMemo(() => (rooms.data ?? []).filter(r => r.active), [rooms.data])
  const ds = departments.data ?? []
  const refsLoading = buildings.isLoading || rooms.isLoading || departments.isLoading
  const refsError = buildings.error || rooms.error || departments.error
  // Reference lists must agree with the server totals before we derive setup issues from them.
  const complete = !!d && !refsLoading && !refsError && bs.length === d.buildings && rs.length === d.rooms && ds.length === d.departments
  const issues = facilityIssues(bs, rs, ds)
  const occupancy = complete && !live.isError ? occupancySummary(rs, live.data) : null
  const total = activityTotal(d?.peak_hours), hasActivity = total !== null && total > 0
  const readings = utilization.data ?? new Map<string, number>()
  const least = leastUsedRooms(rs, readings)

  const attention: { n: number; title: string; hint: string; to: string; tone: Tone; status: string }[] = d ? [
    { n: d.attention.overdue_approvals, title: 'Overdue approval requests', hint: 'Passed their response deadline; escalated requests may need you.', to: '/notifications', tone: 'danger' as Tone, status: 'Overdue' },
    { n: d.attention.shared_flags, title: 'Shared-room cleanliness flags', hint: 'Room photos marked as needing attention.', to: '/photos', tone: 'danger' as Tone, status: 'Room issue' },
    { n: d.attention.maintenance, title: 'Rooms under maintenance', hint: 'Unavailable for booking until cleared.', to: '/buildings', tone: 'warning' as Tone, status: 'Maintenance' },
    ...(complete ? [
      { n: issues.incompleteRooms.length, title: 'Rooms with incomplete records', hint: 'Missing code, floor, capacity or designation.', to: '/buildings', tone: 'warning' as Tone, status: 'Data' },
      { n: issues.emptyBuildings.length, title: 'Buildings without rooms', hint: 'Add rooms to complete the building setup.', to: '/buildings', tone: 'info' as Tone, status: 'Setup' },
      { n: issues.unassignedDepartments.length, title: 'Departments without assigned rooms', hint: 'No department-designated rooms yet.', to: '/departments', tone: 'neutral' as Tone, status: 'Setup' },
    ] : []),
  ].filter(a => a.n > 0) : []

  const buildingPct = (b: Building, mine: Room[]) => {
    if (!d || !hasActivity || !mine.length) return null
    const m = d.util_by_building.filter(x => x.name === b.name)   // names may collide; only trust a unique match
    return m.length === 1 && validPercent(m[0].pct) ? m[0].pct : null
  }
  const buildingRows = useMemo(() => bs.map(b => {
    const mine = rs.filter(r => r.building_id === b.id)
    return { b, mine, pct: buildingPct(b, mine), live: complete && !live.isError ? occupancySummary(mine, live.data) : null }
  }).sort((x, y) => {
    if (order === 'name') return x.b.name.localeCompare(y.b.name)
    // Buildings without a reading always sort last, regardless of direction.
    if (x.pct == null || y.pct == null) return (x.pct == null ? 1 : 0) - (y.pct == null ? 1 : 0) || x.b.name.localeCompare(y.b.name)
    return (order === 'most' ? y.pct - x.pct : x.pct - y.pct) || x.b.name.localeCompare(y.b.name)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [bs, rs, d, order, complete, live.data, live.isError, hasActivity])

  const refresh = () => { void q.refetch(); void buildings.refetch(); void rooms.refetch(); void departments.refetch(); void utilization.refetch(); void live.refetch() }
  const sk = <Skeleton className="h-7 w-14" />
  const readiness = complete ? Math.max(0, rs.length - issues.incompleteRooms.length - (d?.attention.maintenance ?? 0)) : null

  return <DashboardFrame action={{ label: 'Find buildings and rooms', to: '/buildings' }} metrics={
    <section aria-label="Campus statistics" className="dh-stats">
      <Stat to="/buildings" icon={<Buildings size={16} />} label="Total buildings" value={d ? d.buildings.toLocaleString() : sk} note="" />
      <Stat to="/buildings" icon={<DoorOpen size={16} />} label="Total rooms" value={d ? d.rooms.toLocaleString() : sk} note="" />
      <Stat to="/departments" icon={<UsersThree size={16} />} label="Total departments" value={d ? d.departments.toLocaleString() : sk} note="" />
      <Stat to="/buildings" icon={<ShareNetwork size={16} />} label="Shared rooms" value={d ? d.shared_rooms.toLocaleString() : sk} note="" />
    </section>
  }>
    <div className="dh rg campus-role-content">
      {q.isError && <InlineError message={errMsg(q.error)} onRetry={refresh} />}

      <Link to="/campus-3d?mode=fac" className="dh-link">Campus facilities in 3D view<ArrowRight size={13} aria-hidden="true" /></Link>

      <DepartmentSchedules />

      {/* Campus status: readiness numbers, then issues (one line when all clear) */}
      <section className="dh-panel rg-status" aria-labelledby="rg-status-title">
        <header className="dh-panel-head">
          <h2 id="rg-status-title">Campus status</h2>
          {d && <Pill tone={attention.length ? 'warning' : complete ? 'success' : 'neutral'}>{refsLoading ? 'Checking…' : attention.length ? `${attention.length} to review` : complete ? 'All clear' : 'Partial checks'}</Pill>}
        </header>
        {!d || refsLoading ? <div className="p-4"><Skeleton className="h-16" /></div> : <>
          <dl className="rg-status-metrics">
            <div className="rg-status-ready">
              <dt>Ready to book</dt>
              <dd>{complete ? <><strong>{readiness}</strong><span> / {rs.length}</span></> : <span className="dh-na">—</span>}</dd>
              {complete && <Meter value={rs.length ? Math.round(((readiness ?? 0) / rs.length) * 100) : 0} label="Share of rooms ready" />}
            </div>
            <div><dt>Occupied now</dt><dd>{occupancy ? <><strong>{occupancy.occupied}</strong><span> / {occupancy.total}</span></> : <span className="dh-na">—</span>}</dd></div>
            <div><dt>Maintenance</dt><dd><strong>{d.attention.maintenance}</strong></dd></div>
            <div><dt>Incomplete records</dt><dd><strong>{complete ? issues.incompleteRooms.length : '—'}</strong></dd></div>
          </dl>
          {!complete && <div className="px-4 pb-3"><InlineError message="Setup checks need the full facility lists." onRetry={refresh} /></div>}
          {attention.length ? <ul className="dh-issues rg-issues">{attention.map(a => <li key={a.title} className={`is-${a.tone}`}>
            <span className="dh-issue-bar" aria-hidden="true" />
            <span className="rg-issue-count">{a.n}</span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><p className="dh-issue-title">{a.title}</p><Pill tone={a.tone}>{a.status}</Pill></div>
              <p className="dh-issue-detail">{a.hint}</p>
            </div>
            <Link to={a.to} className="dh-link shrink-0" aria-label={`Review ${a.title.toLowerCase()}`}>Review<ArrowRight size={13} aria-hidden="true" /></Link>
          </li>)}</ul>
            : complete && <p className="rg-clear"><CheckCircle size={16} weight="fill" aria-hidden="true" />No overdue approvals, room flags or incomplete records.</p>}
        </>}
      </section>

      {/* Analytics: building table is full width until booking activity exists */}
      <div className={cx('rg-analytics', !hasActivity && 'is-single')}>
        <Panel id="rg-buildings" title="Building utilization" meta="Live occupancy · 30-day utilization" flush
          action={hasActivity ? <label className="rg-select"><span className="sr-only">Sort buildings</span>
            <select value={order} onChange={e => setOrder(e.target.value as Order)} aria-label="Sort buildings">
              <option value="most">Most utilized</option><option value="least">Least utilized</option><option value="name">Building name</option>
            </select></label> : undefined}>
          {buildings.isLoading || rooms.isLoading ? <div className="p-4"><Skeleton className="h-32" /></div>
            : buildings.isError || rooms.isError ? <div className="p-4"><InlineError message="Building details are unavailable." onRetry={refresh} /></div>
            : !bs.length ? <div className="p-4"><Empty icon={<Buildings size={18} />} title="No buildings yet"><Link to="/buildings" className="dh-link">Add building</Link></Empty></div>
            : <div className="dh-table-wrap"><table className="dh-table rg-btable">
              <caption className="sr-only">Buildings with room count, rooms occupied now, and 30-day utilization</caption>
              <thead><tr><th scope="col">Building</th><th scope="col" className="text-right">Rooms</th><th scope="col" className="text-right">Occupied now</th><th scope="col" className="rg-col-util">30-day utilization</th></tr></thead>
              <tbody>{buildingRows.map(({ b, mine, pct, live: lv }) => <tr key={b.id}>
                <th scope="row"><Link to={`/buildings/${b.id}`} className="rg-rowlink">{b.name}</Link>{b.status !== 'operational' && <span className="dh-cell-sub rg-warn">{b.status === 'limited' ? 'Limited operation' : 'Closed'}</span>}</th>
                <td className="text-right tabular-nums">{complete ? mine.length : '—'}</td>
                <td className="text-right tabular-nums whitespace-nowrap">{lv ? <><span className="dh-strong">{lv.occupied}</span><span className="rg-of"> of {lv.total}</span></> : <span className="dh-na" aria-label="Live occupancy unavailable">—</span>}</td>
                <td className="rg-col-util">{pct == null ? <span className="dh-na">—</span>
                  : <div className="rg-util"><Meter value={pct} label={`${b.name} utilization`} /><span className="tabular-nums">{pct}%</span></div>}</td>
              </tr>)}</tbody>
            </table></div>}
        </Panel>

        {hasActivity && <Panel id="rg-peak" title="Peak hours" action={<span className="dh-tag">Last 30 days</span>}>
          {d && <PeakHours hours={d.peak_hours} />}
        </Panel>}
      </div>

      {/* Until the first booking, one slim notice replaces the empty analytics panels */}
      {d && total === null ? <InlineError message="Booking activity could not be loaded." onRetry={refresh} />
        : d && !hasActivity ? <p className="rg-notice"><ChartBar size={16} aria-hidden="true" />Peak hours and least-used rooms appear after the first confirmed booking.</p>
        : hasActivity && <Panel id="rg-least" title="Least-used rooms" meta="Last 30 days" flush
          action={<Link to="/buildings" className="dh-link">Manage rooms<ArrowRight size={13} aria-hidden="true" /></Link>}>
          {utilization.isLoading || refsLoading ? <div className="p-4"><Skeleton className="h-32" /></div>
            : utilization.isError || refsError ? <div className="p-4"><InlineError message="Room usage details could not be loaded." onRetry={refresh} /></div>
            : !complete ? <div className="p-4"><Empty icon={<DoorOpen size={18} />} title="Room inventory is incomplete">Reload to load all rooms.</Empty></div>
            : !least.length ? <div className="p-4"><Empty icon={<DoorOpen size={18} />} title="No room usage readings" /></div>
            : <div className="dh-table-wrap" role="region" aria-label="Least-used rooms" tabIndex={0}><table className="dh-table rg-ltable">
              <caption className="sr-only">Least-used rooms over the last 30 days</caption>
              <thead><tr><th scope="col">Room</th><th scope="col">Building</th><th scope="col">Assignment</th><th scope="col" className="rg-col-util">Utilization</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Open</span></th></tr></thead>
              <tbody>{least.map(r => {
                const pct = readings.get(r.id)!, b = bs.find(x => x.id === r.building_id), dep = ds.find(x => x.id === r.owner_department_id)
                return <tr key={r.id}>
                  <th scope="row"><span className="dh-strong">{r.code}</span><span className="dh-cell-sub">{r.name}</span></th>
                  <td>{b?.name ?? '—'}</td>
                  <td>{r.designation === 'shared' ? <Pill tone="info">Shared</Pill> : r.designation === 'department' ? (dep?.name ?? 'Department') : <Pill tone="neutral">Unassigned</Pill>}</td>
                  <td className="rg-col-util"><div className="rg-util"><Meter value={pct} label={`${r.code} utilization`} tone="low" /><span className="tabular-nums">{pct}%</span></div></td>
                  <td>{r.under_maintenance || r.status === 'maintenance' ? <Pill tone="warning">Maintenance</Pill> : pct === 0 ? <Pill tone="neutral">No recorded use</Pill> : <Pill tone="success">In use</Pill>}</td>
                  <td className="text-right"><Link to={`/buildings/${r.building_id}`} className="dh-link" aria-label={`Open ${r.code} in its building`}>Open<ArrowRight size={13} aria-hidden="true" /></Link></td>
                </tr>
              })}</tbody>
            </table></div>}
        </Panel>}
    </div>
  </DashboardFrame>
}
