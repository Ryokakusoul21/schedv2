import { useRef, useState } from 'react'
import { FileArrowUp } from '@phosphor-icons/react'
import { cx } from './ui'

/** One drop zone for every import; the caller detects the file type, so no format choice is needed. */
export function FileDrop({ hint, busy, disabled, onFile }: { hint: string; busy?: string | null; disabled?: boolean; onFile: (f: File) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const off = disabled || !!busy
  const take = (f?: File) => { if (f && !off) onFile(f) }
  return (
    <>
      <button
        type="button" disabled={off} onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); if (!off) setOver(true) }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files?.[0]) }}
        className={cx('press flex min-h-32 w-full flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed bg-surface p-4 text-center text-sm font-semibold disabled:opacity-60', over ? 'border-primary bg-primary/5' : 'border-line')}
      >
        <FileArrowUp size={28} className={cx('text-primary', busy && 'animate-pulse')} />
        {busy ?? 'Drop a file or choose one'}
        <span className="text-xs font-normal text-ink-soft">{hint}</span>
      </button>
      <input ref={input} type="file" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; take(f) }} />
    </>
  )
}
