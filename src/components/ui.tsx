import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Warning } from '@phosphor-icons/react'

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ')

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('skeleton', className)} aria-hidden />
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('ui-card animate-rise rounded-2xl border border-line bg-surface shadow-soft', className)}>{children}</div>
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'solid' | 'outline' | 'ghost' | 'danger' }
export function Button({ variant = 'solid', className, ...p }: BtnProps) {
  const v = {
    solid: 'bg-primary text-white hover:bg-primary-hover',
    outline: 'border border-primary bg-surface text-primary hover:bg-surface-muted',
    ghost: 'text-ink-soft hover:bg-surface-muted',
    danger: 'bg-danger text-white hover:opacity-90',
  }[variant]
  return (
    <button
      {...p}
      className={cx('ui-button press inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 text-base font-semibold disabled:opacity-50', v, className)}
    />
  )
}

type Tone = 'primary' | 'warning' | 'success'
export function StatCard({ icon, label, value, tone = 'primary' }: { icon: ReactNode; label: string; value: ReactNode; tone?: Tone }) {
  const t = { primary: 'bg-primary/10 text-primary', warning: 'bg-accent-light text-warning', success: 'bg-success/10 text-success' }[tone]
  return (
    <Card className="p-4">
      <div className={cx('mb-3 grid h-9 w-9 place-items-center rounded-lg', t)}>{icon}</div>
      <div className="text-2xl font-bold leading-tight">{value}</div>
      <div className="mt-0.5 text-xs text-ink-soft">{label}</div>
    </Card>
  )
}

export type Status = 'available' | 'occupied' | 'needs_approval' | 'unavailable'
export function StatusDot({ status }: { status: Status }) {
  const m = {
    available: ['bg-success', 'Available', 'text-success'],
    occupied: ['bg-danger', 'Occupied', 'text-danger'],
    needs_approval: ['bg-accent', 'Needs approval', 'text-warning'],
    unavailable: ['bg-ink-soft', 'Unavailable', 'text-ink-soft'],
  }[status]
  return (
    <span className={cx('inline-flex items-center gap-1.5 text-xs font-medium', m[2])}>
      <span className={cx('h-2 w-2 rounded-full', m[0])} />
      {m[1]}
    </span>
  )
}

export function EmptyState({ icon, title, hint, action }: { icon: ReactNode; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
      <div className="grid h-12 w-12 place-items-center rounded-full bg-surface-muted text-ink-soft">{icon}</div>
      <div className="font-semibold">{title}</div>
      {hint && <div className="max-w-xs text-sm text-ink-soft">{hint}</div>}
      {action}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  return (
    <Card className="flex items-center gap-3 p-4">
      <Warning size={22} className="shrink-0 text-danger" />
      <div className="min-w-0 flex-1 text-sm">
        <div className="font-semibold">Something went wrong</div>
        <div className="truncate text-ink-soft">{message}</div>
      </div>
      {onRetry && (
        <Button variant="outline" className="min-h-10 px-3 text-sm" onClick={onRetry}>
          Retry
        </Button>
      )}
    </Card>
  )
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="ui-section-title mb-4 flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-semibold leading-snug">{children}</h2>
      {action}
    </div>
  )
}
