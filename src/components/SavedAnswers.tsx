import { useState } from 'react'
import { Brain, PencilSimple, Trash } from '@phosphor-icons/react'
import { useLearning, useLearningActions } from '../hooks/useSchedule'
import { useRoomList } from '../hooks/useStaffData'
import type { SavedAlias, SavedRule } from '../lib/importLearning'
import { FormError, inputCls } from './form'
import { Button, Card, cx } from './ui'

const KIND_LABEL = { room: 'Rooms', subject: 'Subjects', instructor: 'Instructors' } as const
const day = (iso: string) => new Date(iso).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', timeZone: 'Asia/Manila' })

/** What schedule imports have learned for this department: view, correct, forget, or switch off. */
export function SavedAnswers() {
  const q = useLearning()
  const rooms = useRoomList()
  const act = useLearningActions()
  const [editing, setEditing] = useState<string | null>(null)
  const [value, setValue] = useState('')
  const [confirming, setConfirming] = useState<string | null>(null)
  if (q.isLoading || q.isError || !q.data) return null
  const { aliases, rules } = q.data
  const total = aliases.length + rules.length
  if (!total) return null
  const roomCode = (id: string) => rooms.data?.find((r) => r.id === id)?.code ?? 'Removed room'
  const shown = (a: SavedAlias) => (a.kind === 'room' ? roomCode(a.target) : a.target)
  const save = (a: SavedAlias) => { if (value.trim()) act.update.mutate({ id: a.id, target: value.trim() }, { onSuccess: () => setEditing(null) }) }

  const aliasRow = (a: SavedAlias) => (
    <li key={a.id} className="flex flex-wrap items-center gap-2 py-2">
      {editing === a.id ? (
        <>
          <span className="text-sm">"{a.alias}" →</span>
          {a.kind === 'room' ? (
            <select aria-label={`Room for ${a.alias}`} value={value} onChange={(e) => setValue(e.target.value)} className={cx(inputCls, 'h-10 w-auto min-w-[9rem] text-sm')}>
              {rooms.data?.filter((r) => r.active).map((r) => <option key={r.id} value={r.id}>{r.code}</option>)}
            </select>
          ) : <input aria-label={`New meaning for ${a.alias}`} value={value} maxLength={200} onChange={(e) => setValue(e.target.value)} className={cx(inputCls, 'h-10 min-w-0 flex-1 text-sm')} />}
          <Button className="h-10 px-3 text-sm" disabled={act.update.isPending} onClick={() => save(a)}>Save</Button>
          <Button variant="ghost" className="h-10 px-3 text-sm" onClick={() => setEditing(null)}>Cancel</Button>
        </>
      ) : (
        <>
          <span className="min-w-0 flex-1 text-sm">"{a.alias}" → <strong className="font-semibold">{shown(a)}</strong> <span className="text-xs text-ink-soft">· {day(a.created_at)}</span></span>
          {confirming === a.id ? (
            <>
              <Button variant="ghost" className="h-9 px-3 text-sm" onClick={() => setConfirming(null)}>Keep</Button>
              <Button className="h-9 bg-danger px-3 text-sm hover:bg-danger" disabled={act.remove.isPending} onClick={() => act.remove.mutate(a.id, { onSuccess: () => setConfirming(null) })}>Forget</Button>
            </>
          ) : (
            <>
              <button aria-label={`Edit ${a.alias}`} onClick={() => { setEditing(a.id); setValue(a.target) }} className="press grid h-9 w-9 place-items-center rounded-full text-ink-soft hover:bg-surface-muted"><PencilSimple size={18} /></button>
              <button aria-label={`Forget ${a.alias}`} onClick={() => setConfirming(a.id)} className="press grid h-9 w-9 place-items-center rounded-full text-ink-soft hover:bg-surface-muted"><Trash size={18} /></button>
            </>
          )}
        </>
      )}
    </li>
  )
  const ruleRow = (r: SavedRule) => (
    <li key={r.id} className="flex items-center gap-2 py-2">
      <span className={cx('min-w-0 flex-1 text-sm', !r.active && 'text-ink-soft line-through')}>{r.rule_text} <span className="text-xs text-ink-soft no-underline">· {day(r.created_at)}</span></span>
      <button role="switch" aria-checked={r.active} aria-label={`Use rule: ${r.rule_text}`} disabled={act.toggle.isPending}
        onClick={() => act.toggle.mutate({ id: r.id, text: r.rule_text, rule: r.rule, on: !r.active })}
        className={cx('relative h-6 w-11 shrink-0 rounded-full transition-colors', r.active ? 'bg-primary' : 'bg-line')}>
        <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-soft transition-all', r.active ? 'left-[1.375rem]' : 'left-0.5')} />
      </button>
    </li>
  )
  return (
    <Card className="p-0">
      <details>
        <summary className="flex cursor-pointer items-center gap-2 p-4 font-semibold">
          <Brain size={20} className="text-primary" />Saved answers
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">{total}</span>
        </summary>
        <div className="space-y-3 border-t border-line px-4 pb-4 pt-2">
          {(['room', 'subject', 'instructor'] as const).map((k) => {
            const list = aliases.filter((a) => a.kind === k)
            return list.length > 0 && (
              <section key={k}><h4 className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{KIND_LABEL[k]}</h4><ul className="divide-y divide-line">{list.map(aliasRow)}</ul></section>
            )
          })}
          {rules.length > 0 && <section><h4 className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Rules</h4><ul className="divide-y divide-line">{rules.map(ruleRow)}</ul></section>}
          <FormError error={act.update.error ?? act.remove.error ?? act.toggle.error} />
        </div>
      </details>
    </Card>
  )
}
