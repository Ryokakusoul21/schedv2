import { useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, Envelope } from '@phosphor-icons/react'
import type { AuthError } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { AuthCard, Svg } from '../components/AuthCard'
import { ForgotForm } from '../components/ForgotForm'

const MailI = () => <Svg><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></Svg>
const LockI = () => <Svg><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></Svg>
const EyeI = ({ off }: { off: boolean }) => <Svg><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />{off && <path d="M4 4l16 16" />}</Svg>

// The card is always white, so the fields pin their own colors; the dark theme must not change them.
const field = 'min-h-16 w-full rounded-xl border border-slate-300 !bg-white pl-12 pr-4 text-lg !text-slate-900 shadow-sm outline-none transition placeholder:!text-slate-400 hover:border-slate-400 focus:!border-blue-600 focus:ring-4 focus:ring-blue-600/20 [&:-webkit-autofill]:[-webkit-text-fill-color:#0f172a]'

/** Plain-language sign-in errors. The same wording for "no such account" and "wrong password", so it never reveals which accounts exist. */
function friendly(e: AuthError): string {
  if (e.status === 429 || /rate limit|too many/i.test(e.message)) return 'Too many attempts. Please wait a few minutes and try again.'
  if (/banned|deactivat/i.test(e.message)) return 'This account has been deactivated. Please contact your administrator.'
  if (/invalid/i.test(e.message)) return 'The email or password is not correct.'
  return 'We couldn’t sign you in. Check your connection and try again.'
}

/**
 * The one sign-in screen. Accounts are created by an administrator, so there is no registration. "Forgot password?" opens
 * /forgot-password, which emails a single-use link.
 */
export default function SignIn() {
  const navigate = useNavigate()
  const [view, setView] = useState<'signin' | 'forgot' | 'sent'>(useLocation().pathname === '/forgot-password' ? 'forgot' : 'signin')
  const [sentTo, setSentTo] = useState('')
  const backToSignIn = () => { setView('signin'); navigate('/', { replace: true }) }
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setErr(null)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) setErr(friendly(error))
    setBusy(false) // on success the session listener in AuthProvider takes over and the app appears
  }

  return (
    <AuthCard title={view === 'signin' ? 'Sign in' : view === 'forgot' ? 'Reset password' : 'Check your email'}
      hint={view === 'signin' ? 'Welcome back. Enter your account details to manage schedules and rooms.' : view === 'forgot' ? 'We will email you a reset link.' : 'If an account exists for that email, a reset link is on its way. It works once and expires in 30 minutes.'}>
      {view !== 'signin' ? <>
        {view === 'forgot' ? <ForgotForm onSent={(e) => { setSentTo(e); setView('sent') }} />
          : <div role="status" className="mt-8 flex items-center gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-900"><Envelope size={22} weight="duotone" /><span className="break-all">{sentTo}</span></div>}
        <button type="button" onClick={backToSignIn} className="mt-6 flex w-full items-center justify-center gap-2 text-sm font-medium text-blue-700 hover:underline"><ArrowLeft size={16} />Back to sign in</button>
      </> : <>
          <form onSubmit={submit} className="mt-8 space-y-5">
            <label className="block text-base font-medium text-slate-800">Email address
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-slate-500"><MailI /></span>
                <input required type="email" autoComplete="username" inputMode="email" placeholder="Enter your email" value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
              </div>
            </label>
            <label className="block text-base font-medium text-slate-800">Password
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-slate-500"><LockI /></span>
                <input required type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter your password" value={password} onChange={(e) => setPassword(e.target.value)} className={`${field} pr-12`} />
                <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-slate-500 hover:text-slate-800"><EyeI off={show} /></button>
              </div>
            </label>
            <button type="submit" disabled={busy} className="flex min-h-16 w-full text-lg items-center justify-center gap-2 rounded-xl bg-blue-700 font-semibold text-white transition hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-600/40 focus:ring-offset-2 disabled:opacity-70">
              {busy ? (<><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />Signing in…</>) : 'Sign in →'}
            </button>
            <div className="flex justify-end">
              <button type="button" onClick={() => setView("forgot")} className="text-sm font-medium text-blue-700 underline-offset-4 hover:underline">Forgot password?</button>
            </div>
          </form>
          {err && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}
      </>}
    </AuthCard>
  )
}