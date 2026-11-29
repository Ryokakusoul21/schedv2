import { useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { Eye, EyeSlash } from '@phosphor-icons/react'
import { Button } from './ui'

export const inputCls = 'min-h-12 min-w-0 w-full rounded-xl border border-line bg-surface px-3 text-base'

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block text-sm font-medium">
      {label}
      <div className="mt-1">{children}</div>
      {hint && <span className="mt-1 block text-xs font-normal text-ink-soft">{hint}</span>}
    </label>
  )
}

export function FormError({ error }: { error: unknown }) {
  if (!error) return null
  return <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-danger">{(error as Error).message}</p>
}

/** Two-step destructive button: the first press arms it, the second confirms. No browser dialogs. */
export function ConfirmButton({ label, confirmLabel = 'Tap again to confirm', onConfirm, disabled }: { label: string; confirmLabel?: string; onConfirm: () => void; disabled?: boolean }) {
  const [armed, setArmed] = useState(false)
  return (
    <Button
      type="button" variant={armed ? 'danger' : 'outline'} disabled={disabled} className="min-h-10 px-3 text-sm"
      onBlur={() => setArmed(false)}
      onClick={() => { if (armed) { setArmed(false); onConfirm() } else setArmed(true) }}
    >
      {armed ? confirmLabel : label}
    </Button>
  )
}

/** Password input with a show/hide eye button. */
export function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [show, setShow] = useState(false)
  return (
    <div className="pw-field">
      <input {...props} type={show ? 'text' : 'password'} className={`${inputCls} pr-12`} />
      <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}>{show ? <EyeSlash size={20} /> : <Eye size={20} />}</button>
    </div>
  )
}
