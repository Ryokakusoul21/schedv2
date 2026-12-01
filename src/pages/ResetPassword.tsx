import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Eye, EyeSlash } from '@phosphor-icons/react'
import { supabase } from '../lib/supabase'
import { AuthCard, authButton, authField } from '../components/AuthCard'
import { MIN_PASSWORD_LENGTH, validateNewPassword } from '../../supabase/functions/_shared/password.ts'

async function post<T>(body: Record<string, unknown>): Promise<{ ok: boolean; data: T & { error?: string } }> {
  const response = await fetch('/api/complete-password-reset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  return { ok: response.ok, data: await response.json().catch(() => ({})) }
}

function PasswordField({ label, value, onChange, autoFocus }: { label: string; value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  const [show, setShow] = useState(false)
  return (
    <label className="block text-base font-medium text-slate-800">{label}
      <div className="relative mt-1.5">
        <input required autoFocus={autoFocus} autoComplete="new-password" type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} className={`${authField} pl-4 pr-12`} />
        <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-slate-500 hover:text-slate-800">{show ? <EyeSlash size={20} /> : <Eye size={20} />}</button>
      </div>
    </label>
  )
}

/** Opened from the emailed link: checks it, then saves the new password. */
export default function ResetPassword() {
  const token = useSearchParams()[0].get('token') ?? ''
  const navigate = useNavigate()
  const [email, setEmail] = useState<string | null>(null)
  const [state, setState] = useState<'checking' | 'ready' | 'invalid' | 'done'>('checking')
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    if (!token) { setState('invalid'); return }
    post<{ email: string }>({ action: 'check', token }).then(({ ok, data }) => {
      if (!live) return
      if (ok) { setEmail(data.email); setState('ready') } else setState('invalid')
    }).catch(() => live && setState('invalid'))
    return () => { live = false }
  }, [token])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const why = validateNewPassword(password, { email: email ?? '' })
    if (why) return setError(why)
    if (password !== again) return setError('The new passwords don’t match.')
    setBusy(true); setError(null)
    try {
      const { ok, data } = await post<object>({ token, new_password: password })
      if (ok) { await supabase.auth.signOut().catch(() => undefined); setState('done') }
      else setError(data.error ?? 'We couldn’t update your password. Please try again.')
      if (!ok && (data as { code?: string }).code === 'invalid_link') setState('invalid')
    } catch { setError('We couldn’t update your password. Check your connection and try again.') }
    setBusy(false)
  }

  if (state === 'checking') return <AuthCard title="Checking your link"><p className="mt-6 text-slate-500">One moment…</p></AuthCard>
  if (state === 'invalid') return (
    <AuthCard title="Link not valid" hint="This link has expired or was already used.">
      <Link to="/forgot-password" className={`${authButton} mt-8`}>Request a new link</Link>
      <Link to="/" className="mt-6 block text-center text-sm font-medium text-blue-700 hover:underline">Back to sign in</Link>
    </AuthCard>
  )
  if (state === 'done') return (
    <AuthCard title="Password updated" hint="Sign in with your new password.">
      <button type="button" onClick={() => navigate('/', { replace: true })} className={`${authButton} mt-8`}>Return to sign in</button>
    </AuthCard>
  )
  return (
    <AuthCard title="Choose a new password" hint={<>Resetting the password for <strong className="break-all text-slate-900">{email}</strong></>}>
      <form onSubmit={submit} className="mt-8 space-y-5">
        <PasswordField label="New password" value={password} onChange={setPassword} autoFocus />
        <p className="-mt-3 text-sm text-slate-500">Use at least {MIN_PASSWORD_LENGTH} characters, including a letter and a number.</p>
        <PasswordField label="Confirm new password" value={again} onChange={setAgain} />
        {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <button type="submit" disabled={busy} className={authButton}>{busy ? 'Saving…' : 'Save new password'}</button>
      </form>
    </AuthCard>
  )
}
