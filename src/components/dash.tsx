import type { ReactNode } from 'react'
import { WarningCircle } from '@phosphor-icons/react'
import { cx } from './ui'

/** Shared staff-dashboard primitives (dh-* styles in styles/dept-head.css). */
export function Panel({ id, title, meta, action, children, className, flush }: {
  id: string; title: string; meta?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean
}) {
  return <section id={`${id}-section`} aria-labelledby={id} className={cx("dh-panel", className)}>
    <header className="dh-panel-head">
      <div className="min-w-0"><h2 id={id}>{title}</h2>{meta && <p>{meta}</p>}</div>
      {action}
    </header>
    <div className={flush ? '' : 'dh-panel-body'}>{children}</div>
  </section>
}

export function InlineError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <div role="alert" className="dh-inline-error">
    <WarningCircle size={18} aria-hidden="true" />
    <span className="min-w-0 flex-1">Couldn't load this section. <span className="text-[var(--dh-muted)]">{message}</span></span>
    <button type="button" onClick={onRetry}>Retry</button>
  </div>
}

export function Empty({ icon, tone = 'neutral', title, children }: { icon: ReactNode; tone?: 'neutral' | 'success'; title: string; children?: ReactNode }) {
  return <div className="dh-empty">
    <span className={cx('dh-empty-icon', tone === 'success' && 'is-success')} aria-hidden="true">{icon}</span>
    <div className="min-w-0"><p className="dh-empty-title">{title}</p>{children && <div className="dh-empty-text">{children}</div>}</div>
  </div>
}

export type Tone = 'danger' | 'warning' | 'info' | 'success' | 'neutral'
export const Pill = ({ tone, children }: { tone: Tone; children: ReactNode }) => <span className={`dh-pill is-${tone}`}>{children}</span>
