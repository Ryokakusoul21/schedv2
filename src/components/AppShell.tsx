import { NavLink, Outlet, Link, useLocation } from 'react-router-dom'
import {
  List, House, MagnifyingGlass, QrCode, CalendarCheck, CheckSquareOffset,
  Buildings, UsersThree, CalendarDots, Users, CaretDoubleLeft, CaretDoubleRight, Sun, Moon, ChartLine, UserCircle, Palette, LockKey, SignOut,
} from '@phosphor-icons/react'
import { Fragment, useCallback, useState, type ReactNode } from 'react'
import { useAuth } from '../lib/auth'
import { useView, viewLabel, type View } from '../lib/view'
import { useApprovals } from '../hooks/useApprovals'
import { useTheme } from '../lib/theme'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { Avatar } from './AvatarEditor'
import { cx } from './ui'
import { Dialog } from './Dialog'
import { ActionsMenu } from './ActionsMenu'
import { NotificationPanel } from './NotificationPanel'
import { SchedulingCopilot } from './SchedulingCopilot'
import { RegistrarOperationsCopilot } from './RegistrarOperationsCopilot'

const PROFILE_LINKS: [string, string, ReactNode][] = [
  ['account', 'My account', <UserCircle size={20} />], ['password', 'Password', <LockKey size={20} />], ['appearance', 'Appearance', <Palette size={20} />],
]

/** Account section links plus sign out, shared by the profile menu and the mobile menu. */
function ProfileLinks() {
  return <div className="profile-links">
    {PROFILE_LINKS.map(([tab, label, icon]) => <Link key={tab} to={`/account?tab=${tab}`}>{icon}<span>{label}</span></Link>)}
    <button type="button" className="profile-signout" onClick={() => void supabase.auth.signOut()}><SignOut size={20} /><span>Sign out</span></button>
  </div>
}

/** Profile card header: photo, name, email and current workspace. */
function ProfileMenuBody({ view }: { view: View }) {
  const { profile } = useAuth()
  const email = useQuery({ queryKey: ['auth-email'], queryFn: async () => (await supabase.auth.getUser()).data.user?.email ?? '' })
  return <Link to="/account?tab=account" className="profile-head">
    <Avatar className="profile-head-avatar" />
    <span className="min-w-0"><strong>{profile?.full_name}</strong>{email.data && <small>{email.data}</small>}<em>{viewLabel[view]}</em></span>
  </Link>
}

function AccountActions() {
  return <ProfileLinks />
}

interface NavItem { to: string; label: string; icon: ReactNode }
const sz = { size: 20 }
const item = (to: string, label: string, icon: ReactNode): NavItem => ({ to, label, icon })

/** Nav per workspace. Only routes that exist are listed. */
export function navFor(view: View): NavItem[] {
  const home = item('/', 'Dashboard', <House {...sz} />)
  const book = item('/book', 'Find a room', <MagnifyingGlass {...sz} />)
  const analytics = item('/analytics', 'Analytics', <ChartLine {...sz} />)
  switch (view) {
    case 'dept_head':
      return [home, item('/approvals', 'Approvals', <CheckSquareOffset {...sz} />), item('/schedule', 'Schedule', <CalendarDots {...sz} />), analytics, book, item('/scan', 'Scan QR', <QrCode {...sz} />), item('/bookings', 'My Bookings', <CalendarCheck {...sz} />)]
    case 'registrar':
      return [home, item('/buildings', 'Campus Facilities', <Buildings {...sz} />), item('/departments', 'Departments', <UsersThree {...sz} />), item('/calendar', 'Academic calendar', <CalendarDots {...sz} />), analytics]
    case 'admin':
      return [home, item('/users', 'Users', <Users {...sz} />), analytics]
    default:
      return [home, item('/schedule', 'Schedule', <CalendarDots {...sz} />), book, item('/scan', 'Scan QR', <QrCode {...sz} />), item('/bookings', 'My Bookings', <CalendarCheck {...sz} />)]
  }
}

const INSTITUTION = 'GRANBY COLLEGES OF SCIENCE AND TECHNOLOGY'
const SIDEBAR_KEY = 'rw-sidebar-collapsed'
const readCollapsed = () => { try { return localStorage.getItem(SIDEBAR_KEY) === '1' } catch { return false } }

/** Pending approval count from the same RLS-protected queue the dashboard uses. Hidden at zero. */
function ApprovalsBadge({ dot }: { dot: boolean }) {
  const { data } = useApprovals()
  const n = data?.length ?? 0
  if (!n) return null
  return dot ? <span className="shell-nav-dot" aria-label={`${n} pending`} /> : <span className="shell-nav-badge" aria-label={`${n} pending`}>{n > 99 ? '99+' : n}</span>
}


/** One-tap light/dark switch in the top bar; Account settings has the full choice. */
function ThemeToggle() {
  const { pref, choose } = useTheme()
  const dark = pref === 'dark' || (pref === 'system' && document.documentElement.dataset.theme === 'dark')
  return <button type="button" className="shell-theme-toggle" onClick={() => choose(dark ? 'light' : 'dark')} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} title={dark ? 'Light mode' : 'Dark mode'}>
    {dark ? <Moon size={20} /> : <Sun size={20} />}
  </button>
}

function WorkspaceSearch({ items }: { items: NavItem[] }) {
  const [query, setQuery] = useState('')
  const matches = items.filter(item => item.label.toLowerCase().includes(query.trim().toLowerCase()))
  return <div className="workspace-search">
    <MagnifyingGlass size={16} aria-hidden="true" />
    <input type="search" aria-label="Search workspace pages" placeholder="Search pages…" value={query} onChange={e => setQuery(e.target.value)}
      onKeyDown={e => { if (e.key === 'Escape') setQuery('') }} />
    {query.trim() && <div className="workspace-search-results">
      {matches.length ? matches.map(item => <Link key={item.to} to={item.to} onClick={() => setQuery('')}>{item.icon}{item.label}</Link>) : <p>No matching pages</p>}
    </div>}
  </div>
}

/** Mobile "More" sheet: the pages that do not fit in the bar, account pages, and a profile card with sign out. */
function MoreSheet({ items, view, onClose }: { items: NavItem[]; view: View; onClose: () => void }) {
  const { profile } = useAuth()
  const { views } = useView()
  return <Dialog title="More pages" onClose={onClose}>
    {views.length > 1 && <div className="mb-3"><ViewSwitcher /></div>}
    <div className="more-grid" onClick={onClose}>
      {items.map(n => <NavLink key={n.to} to={n.to} className={({ isActive }) => cx('more-item', isActive && 'is-active')}>
        <span className="more-item-icon">{n.icon}{n.to === '/approvals' && view === 'dept_head' && <ApprovalsBadge dot />}</span>{n.label}
      </NavLink>)}
      {PROFILE_LINKS.map(([tab, label, icon]) => <Link key={tab} to={`/account?tab=${tab}`} className="more-item"><span className="more-item-icon">{icon}</span>{label}</Link>)}
    </div>
    <div className="more-profile">
      <Link to="/account?tab=account" onClick={onClose} className="more-profile-who"><Avatar className="profile-head-avatar" /><span className="min-w-0"><strong>{profile?.full_name}</strong><small>{viewLabel[view]}</small></span></Link>
      <button type="button" aria-label="Sign out" title="Sign out" onClick={() => void supabase.auth.signOut()}><SignOut size={20} /></button>
    </div>
  </Dialog>
}

function ViewSwitcher() {
  const { views, view, setView } = useView()
  if (views.length < 2) return <span className="shell-role">{viewLabel[view]}</span>
  return (
    <select aria-label="Switch workspace" value={view} onChange={(e) => setView(e.target.value as View)}
      className="min-h-11 max-w-[14rem] rounded-lg border border-line bg-surface px-3 text-sm font-semibold text-primary">
      {views.map((v) => <option key={v} value={v}>{viewLabel[v]}</option>)}
    </select>
  )
}

export function AppShell() {
  const { pathname } = useLocation()
  const { view } = useView()
  const nav = navFor(view)
  // Faculty and Head of Department get one bar: Dashboard, Find a room, Scan QR in the middle, My Bookings, More.
  const bookerBar = view === 'faculty' || view === 'dept_head'
  const mobileNav = bookerBar ? ['/', '/book', '/scan', '/bookings'].map(to => nav.find(n => n.to === to)).filter((n): n is NavItem => !!n) : nav
  const moreItems = bookerBar ? nav.filter(n => !mobileNav.includes(n)) : []
  const [open, setOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const closeMore = useCallback(() => setMoreOpen(false), [])
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const toggleCollapsed = () => setCollapsed(c => { const v = !c; try { localStorage.setItem(SIDEBAR_KEY, v ? '1' : '0') } catch { /* storage blocked */ } return v })
  const closeMenu = useCallback(() => setOpen(false), [])
  const { profile } = useAuth()
  const section = pathname.split('/')[1]
  const titles: Record<string, string> = { venues: 'Venue details', buildings: 'Campus Facilities', departments: 'Departments', users: 'Users', calendar: 'Academic year', notifications: 'Notifications', photos: 'Photo review', approvals: 'Approvals', schedule: 'Schedule', book: 'Find a room', bookings: 'My bookings', scan: 'Scan QR', account: 'Account settings', r: 'Room details', photo: 'Room photo', analytics: 'Analytics', 'campus-3d': '3D campus view' }
  const pageTitle = pathname === '/book/venue' ? 'Book a court or stage' : section ? titles[section] ?? 'Workspace' : 'Dashboard'
  const link = ({ isActive }: { isActive: boolean }) =>
    cx('workspace-nav-link press flex items-center gap-3 rounded-xl px-3 py-3 text-base font-medium', isActive ? 'bg-primary/10 text-primary' : 'text-ink-soft hover:bg-surface-muted')

  return (
    <div className={cx(`workspace-shell workspace-shell--${view} min-h-screen lg:grid`, collapsed ? 'lg:grid-cols-[88px_1fr] is-rail' : 'lg:grid-cols-[304px_1fr]')}>
      {/* Account actions live in the top-bar profile menu; the sidebar is navigation only (decision 2026-11-22). */}
      <aside className="shell-sidebar sticky top-0 hidden h-screen flex-col lg:flex" data-collapsed={collapsed || undefined}>
        <Link to="/" className="shell-sidebar-brand" aria-label="Home" title={collapsed ? INSTITUTION : undefined}>
          <img src="/brand/granby-logo.png" alt="" width={32} height={32} />
          {!collapsed && <span className="min-w-0"><strong>{INSTITUTION}</strong></span>}
        </Link>
        <nav aria-label="Primary" className="shell-sidebar-nav">
          {nav.map((n, i) => <Fragment key={n.to}>
            {view === 'dept_head' && (i === 0 || i === 4) && (collapsed
              ? i === 4 && <hr className="shell-sidebar-rule" aria-hidden="true" />
              : <p className="shell-sidebar-label">{i === 0 ? 'Department' : 'Personal booking'}</p>)}
            <NavLink to={n.to} end={n.to === '/'} className="shell-nav-item" title={collapsed ? n.label : undefined} aria-label={collapsed ? n.label : undefined}>
              {n.icon}{!collapsed && <span className="shell-nav-text">{n.label}</span>}
              {n.to === '/approvals' && view === 'dept_head' && <ApprovalsBadge dot={collapsed} />}
            </NavLink>
          </Fragment>)}
        </nav>
        <button type="button" className="shell-collapse" onClick={toggleCollapsed} aria-expanded={!collapsed} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar' : undefined}>
          {collapsed ? <CaretDoubleRight size={18} /> : <><CaretDoubleLeft size={18} /><span>Collapse</span></>}
        </button>
      </aside>

      <div className="flex min-h-full min-w-0 flex-col">
        <header className="shell-topbar sticky top-0 z-30">
          <button aria-label="Open menu" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} className="shell-menu-btn press grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-surface-muted lg:hidden">
            <List size={24} />
          </button>
          <WorkspaceSearch items={nav} />
          <nav aria-label="Breadcrumb" className="shell-breadcrumb"><Link to="/" aria-label="Home" className="shell-mobile-brand lg:hidden"><img src="/brand/granby-logo.png" alt="" width={26} height={26} /><span>{INSTITUTION}</span></Link><Link to="/" className="shell-breadcrumb-root">Workspace</Link><span className="shell-breadcrumb-root" aria-hidden="true">/</span>{section === 'buildings' && pathname.split('/')[2] ? <><Link to="/buildings">Campus Facilities</Link><span aria-hidden="true">/</span><span aria-current="page">Building details</span></> : <span aria-current="page">{pageTitle}</span>}</nav>
          <div className="shell-topbar-actions"><div className="shell-workspace-switch"><ViewSwitcher /></div><NotificationPanel /><ThemeToggle /><div className="shell-profile-menu"><ActionsMenu accessibleLabel="Open profile menu" label={<><Avatar className="shell-avatar" /><span className="shell-profile-name">{profile?.full_name}</span></>}><ProfileMenuBody view={view} /><div className="shell-menu-switch"><ViewSwitcher /></div><ProfileLinks /></ActionsMenu></div></div>
        </header>

        {open && (
          <Dialog title="Menu" onClose={closeMenu}>
              <div className="mb-4"><ViewSwitcher /></div>
              <nav className="flex flex-col gap-1" onClick={() => setOpen(false)}>
                {nav.map((n) => <NavLink key={n.to} to={n.to} end={n.to === '/'} className={link}>{n.icon}{n.label}</NavLink>)}
              </nav>
              <div className="mt-6 border-t border-line pt-4" onClick={() => setOpen(false)}><AccountActions /></div>
          </Dialog>
        )}

        {moreOpen && <MoreSheet items={moreItems} view={view} onClose={closeMore} />}

        <main id="main-content" className="min-w-0 flex-1 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-8"><Outlet /></main>

        {(view === 'faculty' || view === 'dept_head') && <SchedulingCopilot />}
        {view === 'registrar' && <RegistrarOperationsCopilot />}

        <nav aria-label="Primary" className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pt-1.5 lg:hidden">
          <ul className="mx-auto flex max-w-xl justify-around">
            {mobileNav.map((n) => (
              <li key={n.to} className="min-w-0 flex-1">
                {bookerBar && n.to === '/scan'
                  ? <NavLink to={n.to} className={({ isActive }) => cx('primary-nav-scan press', isActive && 'is-active')} aria-label={n.label}>
                    <span className="primary-nav-scan-icon"><QrCode size={26} weight="bold" /></span><span>{n.label}</span>
                  </NavLink>
                  : <NavLink to={n.to} end={n.to === '/'}
                    className={({ isActive }) => cx('primary-nav-link press flex flex-col items-center justify-center gap-1 px-1 py-1 text-[11px] font-medium', isActive ? 'text-primary' : 'text-ink-soft')}>
                    {n.icon}<span className="max-w-full text-center leading-tight">{n.label}</span>
                  </NavLink>}
              </li>
            ))}
            {bookerBar && <li className="relative min-w-0 flex-1">
              <button type="button" aria-haspopup="dialog" aria-expanded={moreOpen} onClick={() => setMoreOpen(true)}
                className={cx('primary-nav-link flex w-full flex-col items-center justify-center gap-1 text-[11px] font-medium text-ink-soft', (moreItems.some(n => n.to === pathname) || pathname === '/account') && 'is-active')}>
                <List size={20} />More
              </button>
              {view === 'dept_head' && <ApprovalsBadge dot />}
            </li>}
          </ul>
        </nav>
      </div>
    </div>
  )
}
