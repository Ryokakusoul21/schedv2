import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { callFunction } from '../lib/functions'
import { MIN_PASSWORD_LENGTH, validateNewPassword } from '../../supabase/functions/_shared/password.ts'

const field = 'min-h-14 w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-600/20'

export default function RecoverPassword() {
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [complete, setComplete] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const { data: { user } } = await supabase.auth.getUser()
    const why = validateNewPassword(password, { email: user?.email ?? '' })
    if (why) return setError(why)
    if (password !== again) return setError('The new passwords don’t match.')
    setBusy(true); setError(null)
    try {
      await callFunction<{ ok: true }>('recover-password', { new_password: password })
      const { data: { session } } = await supabase.auth.getSession()
      if (session?.access_token) await fetch('/api/send-password-notice', { method: 'POST', headers: { Authorization: `Bearer ${session.access_token}` } }).catch(() => undefined)
      setComplete(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'We couldn’t update your password. Please try again.')
    } finally { setBusy(false) }
  }

  const finish = async () => {
    await supabase.auth.signOut()
    window.location.hash = ''
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#FAFBFD] p-4" style={{ background: 'radial-gradient(60rem 40rem at 70% 20%, #E8EEFC 0%, #FAFBFD 60%)' }}>
      <section className="relative w-full max-w-[580px] overflow-hidden rounded-2xl bg-white p-8 shadow-[0_20px_50px_-12px_rgba(15,30,80,.25)] sm:p-14">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-700 via-blue-600 to-amber-400" />
        {complete ? <>
          <h1 className="text-4xl font-bold text-slate-900">Password updated</h1>
          <p className="mt-3 text-base text-slate-600">Sign in with your new password.</p>
          <button type="button" onClick={finish} className="mt-8 min-h-14 w-full rounded-xl bg-blue-700 text-lg font-semibold text-white transition hover:bg-blue-800">Return to sign in</button>
        </> : <>
          <h1 className="text-4xl font-bold text-slate-900">Set a new password</h1>
          <p className="mt-3 text-base text-slate-600">Choose a password with at least {MIN_PASSWORD_LENGTH} characters, including a letter and a number.</p>
          <form onSubmit={submit} className="mt-8 space-y-5">
            <label className="block text-base font-medium text-slate-800">New password<input required autoComplete="new-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} className={`${field} mt-1.5`} /></label>
            <label className="block text-base font-medium text-slate-800">New password again<input required autoComplete="new-password" type="password" value={again} onChange={(e) => setAgain(e.target.value)} className={`${field} mt-1.5`} /></label>
            {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
            <button type="submit" disabled={busy} className="min-h-14 w-full rounded-xl bg-blue-700 text-lg font-semibold text-white transition hover:bg-blue-800 disabled:opacity-70">{busy ? 'Saving…' : 'Save new password'}</button>
          </form>
        </>}
      </section>
    </main>
  )
}
