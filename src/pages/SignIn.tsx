import { useState, type FormEvent } from 'react'
import type { AuthError } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { Field, inputCls } from '../components/form'

const Svg = ({ children, className = 'h-5 w-5' }: { children: React.ReactNode; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>{children}</svg>
)
const MailI = () => <Svg><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></Svg>
const LockI = () => <Svg><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></Svg>
const EyeI = ({ off }: { off: boolean }) => <Svg><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />{off && <path d="M4 4l16 16" />}</Svg>
const CalI = () => <Svg className="h-4 w-4"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></Svg>
const ShieldI = () => <Svg className="h-4 w-4"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z" /></Svg>
const DoorI = () => <Svg className="h-4 w-4"><path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M3 21h18M14 12v1" /></Svg>

const FEATURES = [
  { t: 'Easy room booking', I: CalI },
  { t: 'Double-booking prevention', I: ShieldI },
  { t: 'Real-time room availability', I: DoorI },
]
const field = 'min-h-16 w-full rounded-xl border border-slate-200 bg-slate-50 pl-11 pr-4 text-lg outline-none transition focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-600/30'

/** Plain-language sign-in errors. The same wording for "no such account" and "wrong password", so it never reveals which accounts exist. */
function friendly(e: AuthError): string {
  if (e.status === 429 || /rate limit|too many/i.test(e.message)) return 'Too many attempts. Please wait a few minutes and try again.'
  if (/banned|deactivat/i.test(e.message)) return 'This account has been deactivated. Please contact your administrator.'
  if (/invalid/i.test(e.message)) return 'The email or password is not correct.'
  return 'We couldn’t sign you in. Check your connection and try again.'
}

/**
 * The one sign-in screen. Accounts are created by an administrator, so there is no registration and no "forgot password"
 * link: people who can't sign in ask their administrator, who issues a new temporary password.
 */
export default function SignIn() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [mode, setMode] = useState<'in' | 'forgot'>('in')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const sendReset = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setErr(null)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin })
    if (error && (error.status === 429 || /rate limit/i.test(error.message))) setErr('Too many attempts. Please wait a few minutes and try again.')
    else setSent(true) // same message whether or not the account exists
    setBusy(false)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setErr(null)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) setErr(friendly(error))
    setBusy(false) // on success the session listener in AuthProvider takes over and the app appears
  }

  return (
    <div className="grid min-h-dvh bg-[#FAFBFD] lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden text-white lg:flex lg:flex-col lg:px-14 lg:py-12">
        <img src="/brand/campus.png" alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0" style={{ background: 'linear-gradient(to bottom, rgba(10,25,80,.55), rgba(10,25,80,.93))' }} />
        <div className="absolute -bottom-40 -left-40 h-[28rem] w-[28rem] rounded-full bg-amber-400/20 blur-3xl" aria-hidden />
        <header className="relative flex items-center gap-3">
          <img src="/brand/granby-logo.png" alt="" width={64} height={64} className="h-16 w-16 drop-shadow-lg" />
          <div className="drop-shadow-[0_2px_6px_rgba(10,25,80,.8)]">
            <p className="text-base font-bold uppercase tracking-[0.12em]">AI Driven: Faculty and Room Scheduling System</p>
            <p className="text-sm font-medium text-white/90">Est. 1999</p>
          </div>
        </header>
        <div className="relative mt-auto pb-12">
          <div className="mb-5 h-0.5 w-9 bg-amber-400" />
          <h2 className="max-w-xl text-5xl font-semibold uppercase leading-[1.05] tracking-tight">Granby Colleges of Science and Technology</h2>
          <ul className="mt-9 space-y-3.5 text-sm text-white/90">
            {FEATURES.map(({ t, I }) => (
              <li key={t} className="flex items-center gap-3">
                <span className="flex h-7 w-7 items-center justify-center rounded-md bg-amber-400/15 text-amber-300 ring-1 ring-amber-300/30"><I /></span>{t}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/70">Naic, Cavite, Philippines · © {new Date().getFullYear()}</p>
      </aside>

      <main className="relative flex flex-col items-center justify-center overflow-hidden p-4" style={{ background: 'radial-gradient(60rem 40rem at 70% 20%, #E8EEFC 0%, #FAFBFD 60%)' }}>
        <div className="relative w-full max-w-[580px] overflow-hidden rounded-2xl bg-white p-8 shadow-[0_20px_50px_-12px_rgba(15,30,80,.25)] sm:p-14">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-700 via-blue-600 to-amber-400" />
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <img src="/brand/granby-logo.png" alt="Granby Colleges of Science and Technology seal" width={48} height={48} className="h-12 w-12" />
            <p className="text-xs font-semibold tracking-wide text-slate-500">GRANBY COLLEGES OF SCIENCE AND TECHNOLOGY</p>
          </div>
          <h1 className="text-5xl font-bold text-slate-900">{mode === 'in' ? 'Sign in' : 'Reset password'}</h1>
          <p className="mt-3 text-base text-slate-500">{mode === 'in' ? 'Welcome back. Enter your account details to manage schedules and rooms.' : 'Enter your email and we’ll send you a link to choose a new password.'}</p>
          {mode === 'in' ? (
          <form onSubmit={submit} className="mt-8 space-y-5">
            <label className="block text-base font-medium text-slate-800">Email address
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-slate-400"><MailI /></span>
                <input required type="email" autoComplete="username" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
              </div>
            </label>
            <label className="block text-base font-medium text-slate-800">Password
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-slate-400"><LockI /></span>
                <input required type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter your password" value={password} onChange={(e) => setPassword(e.target.value)} className={`${field} pr-12`} />
                <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-slate-400 hover:text-slate-700"><EyeI off={show} /></button>
              </div>
            </label>
            <div className="-mt-2 text-right"><button type="button" onClick={() => { setMode('forgot'); setErr(null); setSent(false) }} className="text-sm font-semibold text-blue-700 hover:underline">Forgot password?</button></div>
            {err && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}
            <button type="submit" disabled={busy} className="flex min-h-16 w-full text-lg items-center justify-center gap-2 rounded-xl bg-blue-700 font-semibold text-white transition hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-600/40 focus:ring-offset-2 disabled:opacity-70">
              {busy ? (<><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />Signing in…</>) : 'Sign in →'}
            </button>
          </form>
          ) : (
          <form onSubmit={sendReset} className="mt-8 space-y-5">
            {sent ? (
              <p role="status" className="rounded-xl bg-blue-50 p-4 text-base text-blue-900">If an account exists for {email.trim()}, a password reset link is on its way. Check your inbox.</p>
            ) : (<>
              <label className="block text-base font-medium text-slate-800">Email address
                <div className="relative mt-1.5">
                  <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-slate-400"><MailI /></span>
                  <input required type="email" autoComplete="username" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
                </div>
              </label>
              {err && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}
              <button type="submit" disabled={busy} className="flex min-h-16 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 text-lg font-semibold text-white transition hover:bg-blue-800 disabled:opacity-70">{busy ? 'Sending…' : 'Send reset link'}</button>
            </>)}
            <button type="button" onClick={() => { setMode('in'); setErr(null) }} className="w-full text-center text-sm font-semibold text-blue-700 hover:underline">← Back to sign in</button>
          </form>
          )}
        </div>
      </main>
    </div>
  )
}

/** Shown after someone follows the emailed reset link: they choose a new password. */
export function ResetPassword({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (pw.length < 8) { setErr('Use at least 8 characters.'); return }
    setBusy(true); setErr(null)
    const { error } = await supabase.auth.updateUser({ password: pw })
    setBusy(false)
    if (error) setErr('We couldn’t update your password. The link may have expired; request a new one.')
    else onDone()
  }
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#FAFBFD] p-4">
      <form onSubmit={submit} className="w-full max-w-[480px] space-y-5 rounded-2xl bg-white p-10 shadow-[0_20px_50px_-12px_rgba(15,30,80,.25)]">
        <h1 className="text-4xl font-bold text-slate-900">Choose a new password</h1>
        <input required type="password" autoComplete="new-password" placeholder="New password (8+ characters)" value={pw} onChange={(e) => setPw(e.target.value)} className="min-h-14 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-lg outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/30" />
        {err && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}
        <button type="submit" disabled={busy} className="min-h-14 w-full rounded-xl bg-blue-700 text-lg font-semibold text-white disabled:opacity-70">{busy ? 'Saving…' : 'Save password'}</button>
      </form>
    </main>
  )
}
