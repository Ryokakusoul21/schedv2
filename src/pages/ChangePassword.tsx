import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckCircle, Circle, Info } from '@phosphor-icons/react'
import { callFunction } from '../lib/functions'
import { supabase } from '../lib/supabase'
import { MIN_PASSWORD_LENGTH, validateNewPassword } from '../../supabase/functions/_shared/password.ts'
import { Button, Card, SectionTitle } from '../components/ui'
import { Field, FormError, PasswordInput } from '../components/form'
import { SignOutButton } from '../components/SignOutButton'

/**
 * Change your own password. `forced` is the first-sign-in case: an administrator gave you a temporary password and nothing else
 * in the app works until you choose your own (the database enforces that, not just this screen).
 */
export default function ChangePassword({ forced = false, embedded = false }: { forced?: boolean; embedded?: boolean }) {
  const qc = useQueryClient()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [local, setLocal] = useState<string | null>(null)

  const change = useMutation({
    mutationFn: async () => {
      const result = await callFunction<{ ok: true }>('change-password', { current_password: current, new_password: next })
      const { data: { session } } = await supabase.auth.getSession()
      if (session?.access_token) await fetch('/api/send-password-notice', { method: 'POST', headers: { Authorization: `Bearer ${session.access_token}` } }).catch(() => undefined)
      return result
    },
    // refetching the profile drops the "must change" flag, which is what lets the app through
    onSuccess: () => qc.invalidateQueries({ queryKey: ['profile'] }),
  })

  // Only the rules the server enforces, so a ticked list never contradicts it.
  const rules: [boolean, string][] = [
    [next.length >= MIN_PASSWORD_LENGTH, `At least ${MIN_PASSWORD_LENGTH} characters`],
    [/[A-Za-z]/.test(next), 'A letter'],
    [/[0-9]/.test(next), 'A number'],
    [next !== '' && next !== current, 'Different from your current password'],
  ]

  const submit = (e: FormEvent) => {
    e.preventDefault()
    // The same rules the server enforces (it is the one that actually decides); this only saves a round trip.
    const why = validateNewPassword(next, { email: '', current })
    if (why) return setLocal(why)
    if (next !== again) return setLocal('The two new passwords don’t match.')
    setLocal(null)
    change.mutate()
  }

  const body = change.isSuccess && !forced ? (
    <Card className="space-y-3 p-5">
      <div className="flex items-center gap-2 font-semibold"><CheckCircle size={24} weight="fill" className="text-success" />Password changed</div>
      <p className="text-sm text-ink-soft">Your other devices have been signed out.</p>
      <Link to="/" className="block"><Button className="w-full">Back to Home</Button></Link>
    </Card>
  ) : (
    <Card className="space-y-4 p-5">
      {forced && (
        <div className="space-y-1">
          <h1 className="text-xl font-bold">Choose your own password</h1>
          <p className="text-sm text-ink-soft">Replace your temporary password to continue.</p>
        </div>
      )}
      {embedded && !forced && <p className="pw-notice"><Info size={18} />Your other devices are signed out after a change.</p>}
      <form onSubmit={submit} className="space-y-3 pw-form">
        <Field label={forced ? 'Temporary password (from your administrator)' : 'Current password'}>
          <PasswordInput required autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </Field>
        <Field label="New password">
          <PasswordInput required autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        </Field>
        <ul className="pw-rules" aria-label="Password rules">
          {rules.map(([ok, text]) => <li key={text} data-ok={ok}>{ok ? <CheckCircle size={16} weight="fill" /> : <Circle size={16} />}{text}</li>)}
        </ul>
        <Field label="New password again">
          <PasswordInput required autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
        </Field>
        {local && <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-danger">{local}</p>}
        <FormError error={change.error} />
        <Button type="submit" className="w-full" disabled={change.isPending}>{change.isPending ? 'Saving…' : 'Save new password'}</Button>
      </form>
      {forced && <div className="flex justify-center"><SignOutButton /></div>}
    </Card>
  )

  if (embedded) return body
  return forced ? (
    <div className="mx-auto max-w-sm space-y-4 p-4 pt-10">{body}</div>
  ) : (
    <div className="mx-auto max-w-md space-y-4 p-4"><SectionTitle>Change password</SectionTitle>{body}</div>
  )
}
