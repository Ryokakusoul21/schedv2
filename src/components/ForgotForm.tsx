import { useState, type FormEvent } from 'react'
import { ArrowRight, Envelope } from '@phosphor-icons/react'
import { authButton, authField } from './AuthCard'

/** The email form inside the Sign in card. The answer is the same whether or not the email has an account. */
export function ForgotForm({ onSent }: { onSent: (email: string) => void }) {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true); setError(null)
    try {
      const response = await fetch('/api/request-password-reset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim() }) })
      const result = await response.json().catch(() => ({})) as { error?: string }
      if (response.ok) onSent(email.trim())
      else setError(result.error ?? 'We couldn’t send the reset link. Please try again.')
    } catch { setError('We couldn’t send the reset link. Check your connection and try again.') }
    setBusy(false)
  }

  return (
    <form onSubmit={submit} className="mt-8 space-y-5">
      <label className="block text-base font-medium text-slate-800">Email address
        <div className="relative mt-1.5">
          <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-slate-500"><Envelope size={20} /></span>
          <input required autoFocus type="email" autoComplete="username" inputMode="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} className={`${authField} pl-12 pr-4`} />
        </div>
      </label>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <button type="submit" disabled={busy || !email.trim()} className={authButton}>{busy ? 'Sending…' : <><ArrowRight size={18} />Send reset link</>}</button>
    </form>
  )
}
