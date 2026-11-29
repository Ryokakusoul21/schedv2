import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from '@phosphor-icons/react'

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

/** Modal dialog: Escape closes it, focus moves in and is kept inside, and focus returns to what opened it. Bottom sheet on phones. */
export function Dialog({ title, onClose, children, wide = false, className = '', closeDisabled = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; className?: string; closeDisabled?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const id = useId()
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    const first = ref.current?.querySelector<HTMLElement>('input,select,textarea') ?? ref.current?.querySelector<HTMLElement>('button')
    first?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); return }
      if (e.key !== 'Tab' || !ref.current) return
      const items = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null)
      if (!items.length) return
      const a = items[0], z = items[items.length - 1]
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus() }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() }
    }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; opener?.focus?.() }
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }} data-no-print>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={id}
        className={`workspace-dialog ${className} animate-rise max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-surface p-5 shadow-card sm:rounded-2xl sm:p-6 ${wide ? 'sm:max-w-5xl' : 'sm:max-w-xl'}`}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 id={id} className="text-lg font-semibold">{title}</h2>
          <button aria-label="Close" onClick={onClose} disabled={closeDisabled} className="press grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink-soft hover:bg-surface-muted disabled:opacity-40"><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}
