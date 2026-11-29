import { CheckCircle } from '@phosphor-icons/react'
import type { Room } from '../hooks/useStaffData'
import type { ExtractedPage } from '../lib/pdfGrid'
import type { MatchedClass } from '../lib/importMatch'
import { issueKey, type Answer, type AnyIssue, type Choice } from '../lib/importReviewState'
import { questionFor } from '../lib/importQuestions'
import { Button, Card, cx } from './ui'
import { inputCls } from './form'

/** The problem list as a conversation: RoomWise asks one question per flagged cell; the head answers with a button. */
export function ReviewChat({ issues, page, classes, answers, numbers, selected, rooms, roomCode, onAnswer, onUndo, onSelect }: {
  issues: AnyIssue[]; page: ExtractedPage; classes: MatchedClass[]; answers: Map<string, Answer>; numbers: Map<string, number>; selected: string | null
  rooms: Room[]; roomCode: (id: string) => string | undefined; onAnswer: (i: AnyIssue, c: Choice) => void; onUndo: (key: string) => void; onSelect: (cellKey: string) => void
}) {
  if (!issues.length) return <Card className="flex items-center gap-2 p-3 text-sm text-success"><CheckCircle size={20} weight="fill" />No problems in this section</Card>
  // Open questions first, answered ones after, so the next thing to do is always on top.
  const sorted = [...issues].sort((a, b) => Number(answers.has(issueKey(a))) - Number(answers.has(issueKey(b))) || (a.severity === b.severity ? 0 : a.severity === 'red' ? -1 : 1))
  return (
    <ol className="space-y-3" aria-label="Questions">
      {sorted.map((i) => {
        const key = issueKey(i), a = answers.get(key), n = numbers.get(i.cell_key)
        const q = questionFor(i, page, classes, roomCode)
        const text = q.parts.map((x, k) => (x.b ? <strong key={k} className="font-semibold">{x.t}</strong> : <span key={k}>{x.t}</span>))
        if (a) return (
          <li key={key} className="space-y-1.5">
            <button onClick={() => onSelect(i.cell_key)} className="block w-full truncate rounded-2xl rounded-tl-sm bg-surface-muted px-3 py-2 text-left text-xs text-ink-soft">{q.parts.map((x) => x.t).join('')}</button>
            <div className="flex items-center justify-end gap-2">
              <button onClick={() => onUndo(key)} className="text-xs font-semibold text-primary">Undo</button>
              <span className="inline-flex max-w-[85%] items-center gap-1.5 rounded-2xl rounded-tr-sm bg-primary px-3 py-1.5 text-sm text-white"><CheckCircle size={16} weight="fill" className="shrink-0" /><span className="truncate">{a.label}</span></span>
            </div>
          </li>
        )
        return (
          <li key={key} className="space-y-2">
            <button onClick={() => onSelect(i.cell_key)}
              className={cx('flex w-full items-start gap-2 rounded-2xl rounded-tl-sm border bg-surface p-3 text-left text-sm shadow-soft', selected === i.cell_key ? 'border-primary ring-2 ring-primary' : i.severity === 'red' ? 'border-danger' : 'border-warning')}>
              <span className={cx('grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold text-white', i.severity === 'red' ? 'bg-danger' : 'bg-warning')}>{n ?? '!'}</span>
              <span className="min-w-0 leading-relaxed">{text}</span>
            </button>
            <div className="flex flex-wrap justify-end gap-1.5">
              {q.actions.map((act) => act.kind === 'room' ? (
                <select key={act.label} aria-label={act.label} value="" onChange={(e) => e.target.value && onAnswer(i, { type: 'room', roomId: e.target.value })} className={cx(inputCls, 'h-10 w-auto min-w-[10rem] text-sm')}>
                  <option value="">{act.label}…</option>
                  {rooms.filter((r) => r.active).map((r) => <option key={r.id} value={r.id}>{r.code} · {r.capacity} seats</option>)}
                </select>
              ) : act.kind === 'suggestion' ? (
                <Button key={act.label} variant="outline" className="h-10 px-3 text-sm" onClick={() => onAnswer(i, { type: 'suggestion', value: act.value })}>{act.label}</Button>
              ) : (
                <Button key={act.label} variant="ghost" className="h-10 px-3 text-sm" onClick={() => onAnswer(i, { type: 'keep' })}>{act.label}</Button>
              ))}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
