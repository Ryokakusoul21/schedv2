import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { ErrorBoundary } from './components/ErrorBoundary'
import { LockKey } from '@phosphor-icons/react'
import { AppShell } from './components/AppShell'
import { Button, EmptyState, Skeleton } from './components/ui'
import { SignOutButton } from './components/SignOutButton'
import { useAuth } from './lib/auth'
import { useView } from './lib/view'
import { configured, supabase } from './lib/supabase'
import type { Role } from './lib/types'

// Each role's screens are code-split.
const FacultyDashboard = lazy(() => import('./pages/FacultyDashboard'))
const HeadDashboard = lazy(() => import('./pages/HeadDashboard'))
const RegistrarDashboard = lazy(() => import('./pages/RegistrarDashboard'))
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'))
const Book = lazy(() => import('./pages/Book'))
const Bookings = lazy(() => import('./pages/Bookings'))
const Notifications = lazy(() => import('./pages/Notifications'))
const Approvals = lazy(() => import('./pages/Approvals'))
const Schedule = lazy(() => import('./pages/Schedule'))
const Scan = lazy(() => import('./pages/Scan'))
const RoomScan = lazy(() => import('./pages/RoomScan'))
const VenueScan = lazy(() => import('./pages/VenueScan'))
const VenueDetail = lazy(() => import('./pages/VenueDetail'))
const VenueBooking = lazy(() => import('./pages/VenueBooking'))
const Buildings = lazy(() => import('./pages/Buildings'))
const BuildingDetail = lazy(() => import('./pages/BuildingDetail'))
const Departments = lazy(() => import('./pages/Departments'))
const Calendar = lazy(() => import('./pages/Calendar'))
const Users = lazy(() => import('./pages/Users'))
const Analytics = lazy(() => import('./pages/Analytics'))
const RoomPhoto = lazy(() => import('./pages/RoomPhoto'))
const PhotoReview = lazy(() => import('./pages/PhotoReview'))
// The only two authentication screens (spec amendment 2026-11-19): Sign in, and Change password (forced at first sign-in).
// There is deliberately no registration screen and no "forgot password" screen: administrators create accounts and reset passwords.
const SignIn = lazy(() => import('./pages/SignIn'))
const ResetPassword = lazy(() => import('./pages/SignIn').then((m) => ({ default: () => <m.ResetPassword onDone={() => window.location.replace('/')} /> })))
const ChangePassword = lazy(() => import('./pages/ChangePassword'))
const Account = lazy(() => import('./pages/Account'))

const Loading = () => <div className="space-y-3 p-4"><Skeleton className="h-40" /><Skeleton className="h-24" /></div>
const NoAccess = ({ title = 'You don’t have access to this page' }: { title?: string }) => <EmptyState icon={<LockKey size={24} />} title={title} />

/** UI convenience only. The server (RLS + RPC checks) is what actually enforces permissions. */
function Needs({ any, children }: { any: Role[]; children: ReactNode }) {
  const { has } = useAuth()
  return any.some(has) ? <>{children}</> : <NoAccess />
}

function Home() {
  const { view } = useView()
  const { profile } = useAuth()
  if (profile && profile.roles.length === 0) return <NoAccess title="Your account is waiting for a role. An administrator will assign one soon." />
  switch (view) {
    case 'dept_head': return <HeadDashboard />
    case 'registrar': return <RegistrarDashboard />
    case 'admin': return <AdminDashboard />
    default: return <FacultyDashboard />
  }
}

function BookingAccess({ children }: { children: ReactNode }) {
  const { view } = useView()
  if (view !== 'faculty' && view !== 'dept_head') return <NoAccess />
  return <Needs any={['faculty', 'dept_head']}>{children}</Needs>
}

export default function App() {
  const { loading, signedIn, profile, profileError, retryProfile } = useAuth()
  const [recovering, setRecovering] = useState(() => /type=recovery/.test(window.location.hash))
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY') setRecovering(true) })
    return () => data.subscription.unsubscribe()
  }, [])
  if (loading) return <Loading />
  if (!configured)
    return <EmptyState icon={<LockKey size={24} />} title="Backend not configured" hint="Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local (see .env.example)." />
  if (recovering) return <Suspense fallback={<Loading />}><ResetPassword /></Suspense>
  if (!signedIn) return <Suspense fallback={<Loading />}><SignIn /></Suspense>
  if (!profile && profileError && profileError.code !== 'PGRST116')
    // The database ANSWERED with an error (not "no such row"), so say so instead of blaming the account.
    return (
      <EmptyState
        icon={<LockKey size={24} />}
        title="We couldn’t load your account"
        hint={import.meta.env.DEV
          ? `${profileError.message}${/does not exist|schema cache|permission denied/i.test(profileError.message) ? ' The database looks behind the app: run "npx supabase db push".' : ''}`
          : 'Please check your connection and try again. If it keeps happening, contact your administrator.'}
        action={<div className="flex gap-2"><Button className="min-h-10 px-4 text-sm" onClick={retryProfile}>Try again</Button><SignOutButton /></div>}
      />
    )
  if (!profile)
    return (
      <EmptyState
        icon={<LockKey size={24} />}
        title="Your account isn’t set up yet"
        hint={import.meta.env.DEV ? 'Signed in, but there is no profile row for this user. Run supabase/dev-superadmin.sql (or bootstrap.sql) in the SQL editor.' : 'Please ask an administrator to set up your account.'}
        action={<SignOutButton />}
      />
    )
  if (!profile.active) return <EmptyState icon={<LockKey size={24} />} title="This account has been deactivated." hint="Please contact your administrator." action={<SignOutButton />} />
  // An administrator-issued temporary password must be replaced before anything else (the database enforces this too).
  if (profile.must_change_password) return <Suspense fallback={<Loading />}><ChangePassword forced /></Suspense>
  return (
    <ErrorBoundary><Suspense fallback={<Loading />}>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<Home />} />
          <Route path="book" element={<BookingAccess><Book /></BookingAccess>} />
          <Route path="book/venue" element={<BookingAccess><VenueBooking /></BookingAccess>} />
          <Route path="bookings" element={<BookingAccess><Bookings /></BookingAccess>} />
          <Route path="scan" element={<BookingAccess><Scan /></BookingAccess>} />
          <Route path="v/:code" element={<VenueScan />} />
          <Route path="venues/:id" element={<VenueDetail />} />
          <Route path="r/:code" element={<RoomScan />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="account" element={<Account />} />
          <Route path="account/password" element={<ChangePassword />} />
          <Route path="approvals" element={<Needs any={['dept_head']}><Approvals /></Needs>} />
          <Route path="schedule" element={<Needs any={['dept_head']}><Schedule /></Needs>} />
          <Route path="buildings" element={<Needs any={['registrar']}><Buildings /></Needs>} />
          <Route path="buildings/:id" element={<Needs any={["registrar"]}><BuildingDetail /></Needs>} />
          <Route path="rooms" element={<Navigate to="/buildings" replace />} />
          <Route path="departments" element={<Needs any={['registrar']}><Departments /></Needs>} />
          <Route path="calendar" element={<Needs any={['registrar']}><Calendar /></Needs>} />
          <Route path="users" element={<Needs any={['admin']}><Users /></Needs>} />
          <Route path="analytics" element={<Needs any={['admin', 'registrar', 'dept_head']}><Analytics /></Needs>} />
          <Route path="photo/:bookingId" element={<BookingAccess><RoomPhoto /></BookingAccess>} />
          <Route path="photos" element={<Needs any={['dept_head', 'registrar']}><PhotoReview /></Needs>} />
          <Route path="*" element={<NoAccess title="Page not found" />} />
        </Route>
      </Routes>
    </Suspense></ErrorBoundary>
  )
}
