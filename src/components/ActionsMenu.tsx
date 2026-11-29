import { useEffect, useRef, type ReactNode } from 'react'
import { CaretDown, DotsThree } from '@phosphor-icons/react'

/** Native disclosure with normal Tab navigation; Escape restores focus to the trigger. */
export function ActionsMenu({ label = 'More actions', accessibleLabel, compact = false, children }: { label?: ReactNode; accessibleLabel?: string; compact?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])
  return <details ref={ref} className="directory-actions print:hidden" onKeyDown={e => {
    if (e.key === 'Escape' && ref.current?.open) {
      e.stopPropagation(); ref.current.open = false; ref.current.querySelector('summary')?.focus()
    }
  }}>
    <summary title={compact ? accessibleLabel : undefined} aria-label={accessibleLabel ?? (typeof label === 'string' ? label : undefined)} className={compact ? 'press directory-actions-compact' : 'press'}>{compact ? <DotsThree size={24} weight="bold" aria-hidden="true" /> : <>{label}<CaretDown size={14} /></>}</summary>
    <div className="directory-actions-popover" onClick={e => {
      const target = (e.target as HTMLElement).closest('button,a')
      if (target && !target.hasAttribute('disabled') && ref.current) {
        ref.current.open = false; ref.current.querySelector('summary')?.focus()
      }
    }}>{children}</div>
  </details>
}
