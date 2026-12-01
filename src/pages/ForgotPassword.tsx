import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Envelope } from '@phosphor-icons/react'
import { AuthCard, authButton, authField } from '../components/AuthCard'

/** Asks for a password link. The answer is the same whether or not the email has an account. */
export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true); setError(null)
    try {
      const response = await fetch('/api/request-password-reset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim() }) })
      const result = await response.json().catch(() => ({})) as { error?: string }
      if (response.ok) setSent(true)
      else setError(result.error ?? 'We couldn’t send the reset link. Please try again.')
    } catch { setError('We couldn’t send the reset link. Check your connection and try again.') }
    setBusy(false)
  }

  const back = <Link to="/" className="mt-6 flex items-center justify-center gap-2 text-sm font-medium text-blue-700 hover:underline"><ArrowLeft size={16} />Back to sign in</Link>

  return sent ? (
    <AuthCard title="Check your email" hint="If an account exists for that email, a reset link is on its way. It works once and expires in 30 minutes.">
      <div role="status" className="mt-8 flex items-center gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-900"><Envelope size={22} weight="duotone" /><span className="break-all">{email.trim()}</span></div>
      {back}
    </AuthCard>
  ) : (
    <AuthCard title="Reset password" hint="We will email you a reset link.">
      <form onSubmit={submit} className="mt-8 space-y-5">
        <label className="block text-base font-medium text-slate-800">Email address
          <div className="relative mt-1.5">
            <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-slate-500"><Envelope size={20} /></span>
            <input required type="email" autoComplete="username" inputMode="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} className={`${authField} pl-12 pr-4`} />
          </div>
        </label>
        {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <button type="submit" disabled={busy || !email.trim()} className={authButton}>{busy ? 'Sending…' : <><ArrowRight size={18} />Send reset link</>}</button>
      </form>
      {back}
    </AuthCard>
  )
}
