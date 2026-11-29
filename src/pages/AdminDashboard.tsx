import { Link } from 'react-router-dom'
import { Users, Clock, ShieldCheck, Buildings, ArrowRight } from '@phosphor-icons/react'
import { useAdminDash } from '../hooks/useStaffData'
import { DashboardFrame, DashboardTile } from '../components/DashboardFrame'
import { ErrorState, Skeleton } from '../components/ui'

const roleLabel = { admin: 'Administrators', registrar: 'Registrars', dept_head: 'Department heads', faculty: 'Faculty' } as const
const actionText: Record<string, string> = {
  user_created: 'Account created', role_changed: 'Roles changed', user_activated: 'Account activated', user_deactivated: 'Account deactivated',
}

export default function AdminDashboard() {
  const q = useAdminDash()
  const d = q.data
  return (
    <DashboardFrame action={{ label: 'Manage users', to: '/users' }} metrics={<>
      <DashboardTile label="Active users" value={d?.active_users ?? '—'} to="/users" icon={<Users size={18} />} />
      <DashboardTile label="Awaiting a role" value={d?.awaiting_role ?? '—'} to="/users?filter=awaiting" icon={<Clock size={18} />} />
      <DashboardTile label="Super Administrators" value={d?.by_role.admin ?? '—'} to="/users" icon={<ShieldCheck size={18} />} />
      <DashboardTile label="Registrars" value={d?.by_role.registrar ?? '—'} to="/users" icon={<Buildings size={18} />} />
    </>}>
      {q.isError ? <ErrorState message={q.error.message} onRetry={() => q.refetch()} />
        : q.isLoading || !d ? <Skeleton className="h-64" /> : <>
          <section className="staff-notice" aria-labelledby="access-heading">
            <div><h2 id="access-heading">{d.awaiting_role ? 'Assign access to waiting staff' : 'Account access is up to date'}</h2><p>{d.awaiting_role ? `${d.awaiting_role} active ${d.awaiting_role === 1 ? 'account needs' : 'accounts need'} a role before staff can use their workspace.` : 'Every active account has an assigned role.'}</p></div>
            <Link to={d.awaiting_role ? '/users?filter=awaiting' : '/users'} className="staff-secondary">{d.awaiting_role ? 'Assign roles' : 'Manage users'}<ArrowRight size={16} /></Link>
          </section>
          <div className="staff-two-columns">
            <section className="staff-panel" aria-labelledby="account-activity">
              <div className="staff-panel-heading"><h2 id="account-activity">Recent account activity</h2></div>
              {d.recent.length ? <ul className="staff-activity">{d.recent.map((r, i) => <li key={i}>
                <div><strong>{r.detail.name ?? 'Staff account'}</strong><p>{actionText[r.action] ?? r.action}{r.action === 'role_changed' && r.detail.to ? ` · ${r.detail.to.map(role => roleLabel[role as keyof typeof roleLabel] ?? role).join(', ') || 'No roles'}` : ''}</p></div>
                <time dateTime={r.at}>{new Date(r.at).toLocaleString('en-PH', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Taipei' })}</time>
              </li>)}</ul> : <p className="staff-empty">Account changes will appear here.</p>}
            </section>
            <section className="staff-panel" aria-labelledby="roles-heading">
              <div className="staff-panel-heading"><h2 id="roles-heading">Users by role</h2></div>
              <dl className="staff-role-list">{Object.entries(roleLabel).map(([role, label]) => <div key={role}><dt>{label}</dt><dd>{d.by_role[role as keyof typeof d.by_role]}</dd></div>)}</dl>
              <p className="staff-panel-note">A staff member can have more than one role.</p>
            </section>
          </div>
        </>}
    </DashboardFrame>
  )
}
