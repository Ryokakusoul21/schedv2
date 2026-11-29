import { useState, type FormEvent } from 'react'
import { PaperPlaneRight } from '@phosphor-icons/react'
import type { Plan } from '../lib/importCommand'
import { Button, cx } from './ui'
import { inputCls } from './form'

export type ChatEntry =
  | { id: number; who: 'you'; text: string }
  | { id: number; who: 'roomwise'; text: string }
  | { id: number; who: 'preview'; plan: Extract<Plan, { ok: true }>; state: 'open' | 'applied' | 'cancelled' }

/** Typed corrections: the head's message, RoomWise's reply or a preview of exact changes with Confirm and Cancel. */
export function ReviewTyping({ log, busy, disabled, onSend, onConfirm, onCancel }: {
  log: ChatEntry[]; busy: boolean; disabled?: string | null; onSend: (text: string) => void; onConfirm: (id: number) => void; onCancel: (id: number) => void
}) {
  const [text, setText] = useState('')
  const send = (e: FormEvent) => { e.preventDefault(); const t = text.trim(); if (!t || busy) return; onSend(t); setText('') }
  return (
    <div className="space-y-2 border-t border-line pt-3">
      {log.length > 0 && (
        <ol className="space-y-2" aria-label="Typed corrections" aria-live="polite">
          {log.map((e) => e.who === 'you' ? (
            <li key={e.id} className="flex justify-end"><span className="max-w-[85%] rounded-2xl rounded-tr-sm bg-primary px-3 py-1.5 text-sm text-white">{e.text}</span></li>
          ) : e.who === 'roomwise' ? (
            <li key={e.id}><span className="inline-block max-w-[90%] rounded-2xl rounded-tl-sm bg-surface-muted px-3 py-2 text-sm">{e.text}</span></li>
          ) : (
            <li key={e.id} className={cx('space-y-2 rounded-2xl rounded-tl-sm border bg-surface p-3 text-sm', e.state === 'open' ? 'border-primary' : 'border-line opacity-80')}>
              <p className="font-semibold">{e.state === 'applied' ? 'Done' : e.state === 'cancelled' ? 'Cancelled' : `This will change ${e.plan.lines.length === 1 ? '1 item' : `${e.plan.lines.length} items`}:`}</p>
              <ul className="space-y-1 text-ink-soft">{e.plan.lines.map((l) => <li key={l}>{l}</li>)}</ul>
              {e.state === 'open' && (
                <div className="flex justify-end gap-1.5">
                  <Button variant="ghost" className="h-10 px-3 text-sm" onClick={() => onCancel(e.id)}>Cancel</Button>
                  <Button className="h-10 px-4 text-sm" onClick={() => onConfirm(e.id)}>Confirm</Button>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
      <form onSubmit={send} className="flex items-center gap-2">
        <input aria-label="Type a correction" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} disabled={!!disabled}
          placeholder={disabled ?? 'Type a correction, for example: Move 1A Math on Monday to GA 309'} className={cx(inputCls, 'h-11 flex-1 text-sm')} />
        <button type="submit" aria-label="Send" disabled={busy || !text.trim() || !!disabled} className="press grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-white disabled:opacity-40"><PaperPlaneRight size={18} weight="fill" /></button>
      </form>
      {busy && <p className="text-xs text-ink-soft">Reading your message…</p>}
    </div>
  )
}
