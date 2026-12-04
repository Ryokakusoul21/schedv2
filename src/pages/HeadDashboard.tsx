import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight, Bell, CalendarCheck, CalendarDots, ChartBar, CheckCircle, CheckSquareOffset,
  DoorOpen, UploadSimple, Warning, WarningCircle,
} from '@phosphor-icons/react'
import { DashboardFrame } from '../components/DashboardFrame'
import { useAuth } from '../lib/auth'
import { useHeadDash, useProvisional, useDeptRoomBookings, type HeadDash } from '../hooks/useStaffData'
import { useApprovals } from '../hooks/useApprovals'
import { useDecide, useNextClass, useNotifications } from '../hooks/useData'
import { Skeleton, cx } from '../components/ui'
import { Empty, InlineError, Panel, Pill, type Tone } from '../components/dash'
import { fmtDate, fmtTime, parseRange } from '../lib/format'

/* ------------------------------------------------------------------ helpers */

const TZ = 'Asia/Manila'
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const DOW_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]
const H = 36e5

function relTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.round(diff / 6e4)
  if (m < 1) return 'Just now'
  if (m < 60) return `${m} minute${m > 1 ? 's' : ''} ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} hour${h > 1 ? 's' : ''} ago`
  const d = Math.round(h / 24)
  return d < 7 ? `${d} day${d > 1 ? 's' : ''} ago` : new Date(iso).toLocaleDateString('en-PH', { month: 'long', day: 'numeric', timeZone: TZ })
}
const safeRange = (r: string) => { try { return parseRange(r) } catch { return null } }
const errMsg = (e: unknown) => (e as Error)?.message ?? 'Unknown error'

/* ------------------------------------------------------------------ primitives */
/* ------------------------------------------------------------------ header */

/* ------------------------------------------------------------------ stats */

function Stat({ to, icon, label, value, note, unavailable }: { to: string; icon: ReactNode; label: string; value: ReactNode; note: ReactNode; unavailable?: boolean }) {
  return <Link to={to} className="dh-stat">
    <span className="dh-stat-label"><span className="dh-stat-icon" aria-hidden="true">{icon}</span>{label}</span>
    <span className={cx('dh-stat-value', unavailable && 'is-unavailable')}>{value}</span>
    {note && <span className="dh-stat-note">{note}</span>}
    <ArrowRight size={14} className="dh-stat-arrow" aria-hidden="true" />
  </Link>
}

function Stats({ d, dLoading, pending, bookings }: {
  d: HeadDash | undefined; dLoading: boolean
  pending: { n: number | null; overdue: number }
  bookings: { upcoming: number; now: number } | null
}) {
  const sk = <Skeleton className="h-7 w-16" />
  return <section aria-label="Department statistics" className="dh-stats">
    <Stat to="/approvals" icon={<CheckSquareOffset size={16} />} label="Pending approvals"
      value={pending.n ?? sk}
      note={pending.n == null ? 'Loading…' : pending.overdue ? <span className="text-[var(--dh-danger)]">{pending.overdue} past response deadline</span> : pending.n ? 'Oldest request shown below' : 'Queue is clear'} />
    <Stat to="/schedule" icon={<CalendarCheck size={16} />} label="Active room bookings"
      value={bookings ? bookings.upcoming : sk}
      note={bookings ? `${bookings.now} in progress now · next 7 days` : 'Confirmed, in department rooms'} />
    <Stat to="/approvals" icon={<ChartBar size={16} />} label="Room utilization"
      unavailable={!!d && d.rooms === 0}
      value={dLoading ? sk : !d ? '—' : d.rooms === 0 ? 'Unavailable' : `${d.utilization_pct}%`}
      note={d?.rooms === 0 ? 'No rooms assigned to your department' : 'Last 30 days, during opening hours'} />
    <Stat to="/schedule" icon={<CalendarDots size={16} />} label="Scheduled classes"
      value={dLoading ? sk : d ? d.schedule.classes : '—'}
      note={d?.schedule.last_import ? `Last import ${fmtDate(new Date(d.schedule.last_import))}` : d ? 'No schedule imported yet' : 'Upcoming class reservations'} />
  </section>
}

/* ------------------------------------------------------------------ needs attention + schedule status (merged) */

interface Issue { key: string; tone: Tone; status: string; title: string; detail: string; when?: string; action?: { to: string; label: string } }

function Attention({ issues, loading, errors, d, pending }: {
  issues: Issue[]; loading: boolean; errors: { message: string; retry: () => void }[]
  d: HeadDash | undefined; pending: number | null
}) {
  const imported = !!d?.schedule.last_import
  const tasks = issues.length + (d && !imported ? 1 : 0)
  return <Panel id="dh-attention" title="Needs your attention" className="dh-work-area" flush
    action={tasks > 0 ? <Pill tone="warning">{tasks} {tasks === 1 ? 'action' : 'actions'}</Pill> : undefined}>
    {d && <div className={cx('dh-schedule-task', !imported && 'is-setup')}>
      <span className="dh-work-icon" aria-hidden="true">{imported ? <CalendarCheck size={22} /> : <UploadSimple size={22} />}</span>
      <div className="min-w-0 flex-1">
        <h3>{imported ? 'Department schedule imported' : 'Upload your department schedule'}</h3>
        <p>{imported ? `Last import ${fmtDate(new Date(d.schedule.last_import!))} · ${d.schedule.classes} upcoming class reservations` : 'Reserve class rooms for the term by importing your timetable.'}</p>
      </div>
      <Link to="/schedule" className={cx('dh-btn', imported ? 'is-secondary' : 'is-primary')}>{imported ? 'Manage schedule' : 'Upload schedule'}<ArrowRight size={16} aria-hidden="true" /></Link>
    </div>}
    {errors.map((error, index) => <div key={index} className="p-4"><InlineError message={error.message} onRetry={error.retry} /></div>)}
    {loading ? <div role="status" aria-label="Checking department tasks" className="p-4"><Skeleton className="h-12" /></div>
      : issues.length > 0 ? <ul className="dh-issues">{issues.map(issue => <li key={issue.key} className={`is-${issue.tone}`}>
        <span className="dh-issue-bar" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><p className="dh-issue-title">{issue.title}</p><Pill tone={issue.tone}>{issue.status}</Pill></div>
          <p className="dh-issue-detail">{issue.detail}{issue.when && <> · {issue.when}</>}</p>
        </div>
        {issue.action && <Link to={issue.action.to} className="dh-link shrink-0">{issue.action.label}<ArrowRight size={14} aria-hidden="true" /></Link>}
      </li>)}</ul>
      : errors.length === 0 && pending != null && <div className="dh-work-clear"><CheckCircle size={19} weight="fill" aria-hidden="true" /><span>{pending ? 'No overdue requests or room issues.' : 'No pending requests or room issues.'}</span></div>}
  </Panel>
}

/* ------------------------------------------------------------------ pending approvals */

function PendingApprovals({ q }: { q: ReturnType<typeof useApprovals> }) {
  const decide = useDecide()
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null)
  const rows = useMemo(() => [...(q.data ?? [])].sort((a, b) =>
    new Date(a.bookings.created_at).getTime() - new Date(b.bookings.created_at).getTime()).slice(0, 5), [q.data])
  const act = (booking: string, approve: boolean, room: string) => {
    setFeedback(null)
    decide.mutate({ booking, approve }, {
      onSuccess: () => { setFeedback({ ok: true, text: `${approve ? 'Approved' : 'Declined'} request for ${room}.` }); void q.refetch() },
      onError: e => setFeedback({ ok: false, text: errMsg(e) }),
    })
  }
  const total = q.data?.length ?? 0
  if (q.isSuccess && !rows.length && !feedback) return null
  return <Panel id="dh-pending" title="Pending approvals" meta={total > rows.length ? `Oldest ${rows.length} of ${total} requests` : 'Oldest requests first'}
    action={<Link to="/approvals" className="dh-link">View all<ArrowRight size={13} aria-hidden="true" /></Link>} flush>
    {feedback && <p role="status" className={cx('dh-feedback', feedback.ok ? 'is-ok' : 'is-err')}>{feedback.ok ? <CheckCircle size={16} weight="fill" /> : <WarningCircle size={16} weight="fill" />}{feedback.text}</p>}
    {q.isLoading ? <div className="space-y-2 p-4"><Skeleton className="h-11" /><Skeleton className="h-11" /><Skeleton className="h-11" /></div>
      : q.isError ? <div className="p-4"><InlineError message={errMsg(q.error)} onRetry={() => q.refetch()} /></div>
      : !rows.length ? <div className="p-4"><Empty icon={<CheckCircle size={18} weight="fill" />} tone="success" title="No pending room requests">New requests appear here.</Empty></div>
      : <div className="dh-table-wrap"><table className="dh-table">
        <thead><tr><th scope="col">Requester</th><th scope="col">Room</th><th scope="col">Booking</th><th scope="col" className="dh-col-sub">Submitted</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>{rows.map(r => {
          const range = safeRange(r.bookings.time_range)
          const due = new Date(r.respond_by).getTime() - Date.now()
          return <tr key={r.id}>
            <td><span className="dh-strong">{r.bookings.profiles?.full_name ?? 'Unknown'}</span><span className="dh-cell-sub">{r.bookings.title}</span></td>
            <td><span className="dh-strong">{r.bookings.rooms?.name}</span>{r.count > 1 && <span className="dh-cell-sub">{r.count} dates, one decision</span>}</td>
            <td>{range ? <><span>{fmtDate(range.start)}</span><span className="dh-cell-sub">{fmtTime(range.start)} – {fmtTime(range.end)}</span></> : '—'}</td>
            <td className="dh-col-sub"><span>{relTime(r.bookings.created_at)}</span></td>
            <td>{due < 0 ? <Pill tone="danger">Overdue</Pill> : due < 24 * H ? <Pill tone="warning">Due {fmtTime(new Date(r.respond_by))}</Pill> : <Pill tone="neutral">Due {fmtDate(new Date(r.respond_by))}</Pill>}</td>
            <td><div className="dh-row-actions">
              <button type="button" className="dh-mini is-approve" disabled={decide.isPending} onClick={() => act(r.bookings.id, true, r.bookings.rooms?.name)}>Approve</button>
              <button type="button" className="dh-mini" disabled={decide.isPending} onClick={() => act(r.bookings.id, false, r.bookings.rooms?.name)}>Decline</button>
            </div></td>
          </tr>
        })}</tbody>
      </table></div>}
  </Panel>
}

/* ------------------------------------------------------------------ department activity */

function DeptActivity({ d, pending }: { d: HeadDash; pending: number | null }) {
  return <section className="dh-activity-strip" aria-labelledby="dh-activity">
    <header><h2 id="dh-activity">Department activity</h2></header>
    <dl>
      <div><dt><Link to="/approvals">Pending approvals<ArrowRight size={14} aria-hidden="true" /></Link><small>Current queue</small></dt><dd className={pending ? 'is-warning' : ''}>{pending ?? 'Unavailable'}</dd></div>
      <div><dt><Link to="/photos">Cleanliness flags<ArrowRight size={14} aria-hidden="true" /></Link><small>Last 30 days</small></dt><dd className={d.flags ? 'is-danger' : ''}>{d.flags}</dd></div>
      <div><dt>No-show rate<small>Last 30 days</small></dt><dd>{d.no_show_pct == null ? <span className="dh-na">Not enough data</span> : `${d.no_show_pct}%`}</dd></div>
    </dl>
  </section>
}

function NextClassCard() {
  const q = useNextClass('department')
  if (q.isLoading) return <Skeleton className="h-28" />
  if (q.isError) return <InlineError message={q.error.message} onRetry={() => void q.refetch()} />
  const next = q.data
  if (!next) return <Panel id="dh-next-class" title="Next class"><p className="dh-note">No upcoming confirmed classes. <Link className="text-primary" to="/schedule">Open Schedule</Link></p></Panel>
  const range = safeRange(next.time_range)
  if (!range) return null
  return <Panel id="dh-next-class" title={next.starts_today ? "Today's next class" : 'Next scheduled class'} action={<Link className="dh-link" to="/schedule">View schedule</Link>}>
    <Link to="/schedule" className="dh-next-class-link"><strong>{next.title}</strong><span>{fmtDate(range.start)} · {fmtTime(range.start)} – {fmtTime(range.end)}</span><span>{next.room_name}</span></Link>
  </Panel>
}

/* ------------------------------------------------------------------ room utilization */

function Utilization({ d, bookings, onRetry }: { d: HeadDash; bookings: ReturnType<typeof useDeptRoomBookings>; onRetry: () => void }) {
  const valid = d.util_by_day.length === 7 && d.util_by_day.every(value => Number.isFinite(value) && value >= 0 && value <= 100)
  const hasData = valid && d.rooms > 0 && d.util_by_day.some(value => value > 0)
  const max = Math.max(...d.util_by_day, 0)
  const peak = hasData ? d.util_by_day.indexOf(max) : -1
  const byRoom = useMemo(() => {
    const m = new Map<string, number>()
    for (const b of bookings.data ?? []) m.set(b.rooms.name, (m.get(b.rooms.name) ?? 0) + 1)
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }, [bookings.data])
  const roomMax = byRoom[0]?.[1] ?? 0
  return <Panel id="dh-util" title="Room utilization" meta="Last 30 days" className="dh-util"
    action={valid && d.rooms > 0 ? <div className="dh-util-total"><strong>{d.utilization_pct}%</strong><span>of opening hours booked</span></div> : undefined}>
    <div className={cx('dh-util-grid', !hasData && !byRoom.length && !bookings.isError && 'is-empty')}>
      {!hasData ? <div className="dh-usage-empty"><ChartBar size={22} aria-hidden="true" /><div>
        <h3>{d.rooms === 0 ? 'No department rooms assigned' : !valid ? 'Room usage is unavailable' : 'No room usage recorded yet'}</h3>
        <p>{d.rooms === 0 ? 'The registrar can assign rooms to your department.' : !valid ? 'Try loading usage data again.' : 'Room usage will appear after confirmed bookings take place.'}</p>
        {!valid && d.rooms > 0 && <button type="button" className="dh-link" onClick={onRetry}>Retry usage</button>}
      </div></div> :
        <div>
          <p className="dh-subhead">By day of week</p>
          <ul className="dh-bars" role="list" aria-label="Average room utilization by day of week, last 30 days">
            {WEEK_ORDER.map(i => <li key={i} className="dh-bar-row" title={`${DOW_LONG[i]}: ${d.util_by_day[i]}% of opening hours booked`}>
              <span className="dh-bar-label">{DOW[i]}</span>
              <span className="dh-bar-track"><span className={cx('dh-bar-fill', i === peak && 'is-peak')} style={{ width: `${Math.min(100, d.util_by_day[i])}%` }} /></span>
              <span className="dh-bar-value">{d.util_by_day[i]}%</span>
            </li>)}
          </ul>
          <div className="dh-scale" aria-hidden="true"><span>0%</span><span>50%</span><span>100%</span></div>
        </div>}
        {(hasData || bookings.isError || byRoom.length > 0) && <div>
          <p className="dh-subhead">Confirmed bookings per room · next 7 days</p>
          {bookings.isLoading ? <Skeleton className="h-28" />
            : bookings.isError ? <InlineError message={errMsg(bookings.error)} onRetry={() => bookings.refetch()} />
            : !byRoom.length ? <p className="dh-note">None this week.</p>
            : <ul className="dh-bars" aria-label="Confirmed bookings per department room, next 7 days">
              {byRoom.slice(0, 6).map(([name, n]) => <li key={name} className="dh-bar-row is-room" title={`${name}: ${n} confirmed booking${n === 1 ? '' : 's'} in the next 7 days`}>
                <span className="dh-bar-label">{name}</span>
                <span className="dh-bar-track"><span className="dh-bar-fill is-muted" style={{ width: `${(n / roomMax) * 100}%` }} /></span>
                <span className="dh-bar-value">{n}</span>
              </li>)}
            </ul>}
          {byRoom.length > 6 && <p className="dh-note mt-2">+{byRoom.length - 6} more rooms with bookings.</p>}
        </div>}
      </div>
    {hasData && <p className="dh-foot">Confirmed and completed bookings, during opening hours.</p>}
  </Panel>
}

/* ------------------------------------------------------------------ recent activity */

const EVENT: Record<string, { label: string; tone: Tone }> = {
  approval_request: { label: 'Request submitted', tone: 'warning' }, approval_reminder: { label: 'Reminder', tone: 'warning' },
  request_sent: { label: 'Request sent', tone: 'info' }, approved: { label: 'Approved', tone: 'success' }, declined: { label: 'Declined', tone: 'danger' },
  room_unavailable: { label: 'Room unavailable', tone: 'danger' }, bumped: { label: 'Moved', tone: 'danger' },
  released: { label: 'Released', tone: 'neutral' }, takeover: { label: 'Reassigned', tone: 'neutral' },
  photo_flag: { label: 'Room flag', tone: 'danger' }, photo_review: { label: 'Photo review', tone: 'warning' },
  photo_contest: { label: 'Contested', tone: 'warning' }, photo_result: { label: 'Photo result', tone: 'neutral' },
  photo_reviewed: { label: 'Reviewed', tone: 'success' }, photo_reminder: { label: 'Photo reminder', tone: 'neutral' },
  reminder: { label: 'Reminder', tone: 'neutral' }, waitlist: { label: 'Waitlist', tone: 'info' },
}

function RecentActivity() {
  const q = useNotifications()
  const items = (q.data ?? []).slice(0, 5)
  return <Panel id="dh-recent" title="Recent activity" className="dh-recent"
    action={<Link to="/notifications" className="dh-link">All notifications<ArrowRight size={13} aria-hidden="true" /></Link>} flush>
    {q.isLoading ? <div className="space-y-2 p-4"><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
      : q.isError ? <div className="p-4"><InlineError message={errMsg(q.error)} onRetry={() => q.refetch()} /></div>
      : !items.length ? <div className="p-4"><Empty icon={<Bell size={18} />} title="No recent activity" /></div>
      : <ol className="dh-timeline">{items.map(n => {
        const e = EVENT[n.type] ?? { label: 'Update', tone: 'neutral' as Tone }
        return <li key={n.id} className={cx(!n.read_at && 'is-unread')}>
          <span className={`dh-dot is-${e.tone}`} aria-hidden="true" />
          <div className="min-w-0 flex-1"><p className="dh-strong">{n.title}</p>{n.body && <p className="dh-cell-sub">{n.body}</p>}</div>
          <Pill tone={e.tone}>{e.label}</Pill>
          <time className="dh-time" dateTime={n.created_at}>{relTime(n.created_at)}</time>
        </li>
      })}</ol>}
  </Panel>
}

/* ------------------------------------------------------------------ page */

export default function HeadDashboard() {
  const { profile } = useAuth()
  const dash = useHeadDash()
  const approvals = useApprovals()
  const provisional = useProvisional(profile?.department_id)
  const bookings = useDeptRoomBookings(profile?.department_id)
  const d = dash.data

  const overdue = (approvals.data ?? []).filter(r => new Date(r.respond_by).getTime() < Date.now())
  const dueSoon = (approvals.data ?? []).filter(r => { const t = new Date(r.respond_by).getTime() - Date.now(); return t >= 0 && t < 24 * H })

  const bookingStats = useMemo(() => {
    if (!bookings.data) return null
    const now = Date.now()
    return { upcoming: bookings.data.length, now: bookings.data.filter(b => { const r = safeRange(b.time_range); return r && r.start.getTime() <= now && r.end.getTime() > now }).length }
  }, [bookings.data])

  const issues: Issue[] = []
  if (overdue.length) {
    const oldest = overdue.reduce((a, b) => (a.respond_by < b.respond_by ? a : b))
    issues.push({ key: 'overdue', tone: 'danger', status: 'Overdue', title: `${overdue.length} request${overdue.length > 1 ? 's' : ''} past response deadline`, detail: `Oldest: ${oldest.bookings.rooms?.name} for ${oldest.bookings.profiles?.full_name ?? 'a requester'}. Overdue requests escalate.`, when: `due ${relTime(oldest.respond_by)}`, action: { to: '/approvals', label: 'Review' } })
  }
  if (dueSoon.length) issues.push({ key: 'soon', tone: 'warning', status: 'Due today', title: `${dueSoon.length} request${dueSoon.length > 1 ? 's' : ''} due within 24 hours`, detail: 'Decide before the response deadline passes.', action: { to: '/approvals', label: 'Review' } })
  if (provisional.data?.length) {
    const first = safeRange(provisional.data[0].time_range)
    issues.push({ key: 'walkin', tone: 'warning', status: 'Provisional', title: `${provisional.data.length} walk-in booking${provisional.data.length > 1 ? 's' : ''} to confirm`, detail: `${provisional.data[0].rooms.name} · ${provisional.data[0].profiles?.full_name ?? 'Walk-in'}`, when: first ? `${fmtDate(first.start)} ${fmtTime(first.start)}` : undefined, action: { to: '/approvals', label: 'Review' } })
  }
  if (d && d.flags > 0) issues.push({ key: 'flags', tone: 'danger', status: 'Room issue', title: `${d.flags} cleanliness flag${d.flags > 1 ? 's' : ''} in department rooms`, detail: 'Room photos marked as needing attention in the last 30 days.', action: { to: '/photos', label: 'Review photos' } })
  if (d && d.rooms === 0) issues.push({ key: 'rooms', tone: 'neutral', status: 'Setup', title: 'No rooms assigned to your department', detail: 'Ask the registrar to assign department rooms.' })

  const attnErrors = [
    dash.isError && { message: errMsg(dash.error), retry: () => void dash.refetch() },
    provisional.isError && { message: errMsg(provisional.error), retry: () => void provisional.refetch() },
  ].filter(Boolean) as { message: string; retry: () => void }[]

  return <DashboardFrame action={{ label: 'Review approvals', to: '/approvals' }} secondary={{ label: 'Manage schedule', to: '/schedule' }} metrics={
    <Stats d={d} dLoading={dash.isLoading}
      pending={{ n: approvals.data ? approvals.data.length : null, overdue: overdue.length }}
      bookings={bookingStats} />
  }>
    <div className="dh campus-role-content dh-workspace">
    <Attention issues={issues} loading={approvals.isLoading || provisional.isLoading || dash.isLoading} errors={attnErrors} d={d} pending={approvals.isError ? null : approvals.data?.length ?? null} />
    <PendingApprovals q={approvals} />
    <NextClassCard />

    {d && <>
      <DeptActivity d={d} pending={approvals.isError ? null : approvals.data?.length ?? null} />
      <Utilization d={d} bookings={bookings} onRetry={() => void dash.refetch()} />
    </>}

    <RecentActivity />

    {dash.isFetching && !dash.isLoading && <span className="sr-only" role="status">Refreshing department data</span>}
    {!d && !dash.isLoading && !dash.isError && <p className="dh-note"><Warning size={14} className="inline" /> Department data unavailable.</p>}
  </div>
  </DashboardFrame>
}
