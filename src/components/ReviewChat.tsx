import { useMemo, useState } from 'react'
import { CheckCircle } from '@phosphor-icons/react'
import type { Room } from '../hooks/useStaffData'
import type { ExtractedPage } from '../lib/pdfGrid'
import type { MatchedClass } from '../lib/importMatch'
import { issueKey, type Answer, type AnyIssue, type Choice } from '../lib/importReviewState'
import { questionFor } from '../lib/importQuestions'
import { Button, Card, cx } from './ui'
import { inputCls } from './form'

// What each kind of problem is called in the grouped list.
const GROUP: Record<string, string> = {
  room_unknown: 'Room not in the room list', room_ambiguous: 'Room could be several', room_missing: 'No room printed', room_tba: 'Room is TBA',
  room_conflict: 'Room used twice', over_capacity: 'Room too small', section_overlap: 'Section overlaps itself',
  subject_variant: 'Subject spelled differently', subject_unmatched: 'Subject not in the list', legend_not_in_grid: 'Subject not in the timetable',
  hours_units_mismatch: 'Hours do not match units',
  instructor_conflict: 'Instructor in two places', instructor_variant: 'Instructor name differs', instructor_incomplete: 'Instructor name incomplete', instructor_ambiguous: 'Instructor names mixed',
}
const sectionName = (p: ExtractedPage) => (p.section ?? `Page ${p.page}`).replace(/\s*[–-]\s*/, '-')

/** Every open question in the file, grouped by kind of problem. Answers sit inside each card; tapping the text only shows it on the page. */
export function ReviewChat({ issues, pages, pageNo, classes, answers, numbers, selected, rooms, roomCode, sameCount, onAnswer, onUndo, onSelect }: {
  issues: AnyIssue[]; pages: ExtractedPage[]; pageNo: number; classes: MatchedClass[]; answers: Map<string, Answer>; numbers: Map<number, Map<string, number>>; selected: string | null
  rooms: Room[]; roomCode: (id: string) => string | undefined; sameCount: (i: AnyIssue) => number
  onAnswer: (i: AnyIssue, c: Choice) => void; onUndo: (key: string) => void; onSelect: (i: AnyIssue) => void
}) {
  const [only, setOnly] = useState<number | 'all'>('all')
  const open = issues.filter((i) => !answers.has(issueKey(i)))
  const shown = (list: AnyIssue[]) => (only === 'all' ? list : list.filter((i) => i.page === only))
  const groups = useMemo(() => {
    const by = new Map<string, AnyIssue[]>()
    for (const i of shown(open)) by.set(GROUP[i.code] ?? 'Other', [...(by.get(GROUP[i.code] ?? 'Other') ?? []), i])
    const red = (l: AnyIssue[]) => l.some((i) => i.severity === 'red')
    return [...by.entries()].sort(([, a], [, b]) => Number(red(b)) - Number(red(a)) || b.length - a.length)
      .map(([name, list]) => [name, [...list].sort((a, b) => a.page - b.page || (a.severity === b.severity ? 0 : a.severity === 'red' ? -1 : 1))] as const)
  }, [issues, answers, only]) // eslint-disable-line react-hooks/exhaustive-deps
  const done = shown(issues.filter((i) => answers.has(issueKey(i))))

  if (!issues.length) return <Card className="flex items-center gap-2 p-3 text-sm text-success"><CheckCircle size={20} weight="fill" />No problems in this file</Card>
  const pageOf = (i: AnyIssue) => pages.find((p) => p.page === i.page)!
  const text = (i: AnyIssue) => questionFor(i, pageOf(i), classes, roomCode)

  const row = (i: AnyIssue) => {
    const q = text(i), n = i.page === pageNo ? numbers.get(i.page)?.get(i.cell_key) : undefined, more = sameCount(i)
    const red = i.severity === 'red'
    return (
      <li key={issueKey(i)} className={cx('overflow-hidden rounded-2xl border bg-surface shadow-soft', selected === i.cell_key ? 'border-primary ring-2 ring-primary' : red ? 'border-danger' : 'border-warning')}>
        <button onClick={() => onSelect(i)} aria-label="Show on the page" className="flex w-full items-start gap-2 p-3 text-left text-sm">
          <span className={cx('grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold text-white', red ? 'bg-danger' : 'bg-warning')}>{n ?? '!'}</span>
          <span className="min-w-0 leading-relaxed">{q.parts.map((x, k) => (x.b ? <strong key={k} className="font-semibold">{x.t}</strong> : <span key={k}>{x.t}</span>))}</span>
        </button>
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface-muted px-3 py-2">
          {more > 0 && <span className="mr-auto text-xs font-medium text-ink-soft">Applies to {more} more</span>}
          {q.actions.map((act) => act.kind === 'room' ? (
            <select key={act.label} aria-label={act.label} value="" onChange={(e) => e.target.value && onAnswer(i, { type: 'room', roomId: e.target.value })} className={cx(inputCls, 'h-10 w-auto min-w-[10rem] text-sm font-medium')}>
              <option value="">{act.label}…</option>
              {rooms.filter((r) => r.active).map((r) => <option key={r.id} value={r.id}>{r.code} · {r.capacity} seats</option>)}
            </select>
          ) : act.kind === 'suggestion' ? (
            <Button key={act.label} className="h-10 px-3 text-sm" onClick={() => onAnswer(i, { type: 'suggestion', value: act.value })}>{act.label}</Button>
          ) : (
            <Button key={act.label} variant="outline" className="h-10 px-3 text-sm" onClick={() => onAnswer(i, { type: 'keep' })}>{act.label}</Button>
          ))}
        </div>
      </li>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Show questions from">
        {(['all', ...pages.map((p) => p.page)] as (number | 'all')[]).map((v) => {
          const count = v === 'all' ? open.length : open.filter((i) => i.page === v).length
          if (v !== 'all' && !count && only !== v) return null
          return (
            <button key={v} aria-pressed={only === v} onClick={() => setOnly(v)}
              className={cx('press h-8 rounded-full border px-3 text-xs font-semibold', only === v ? 'border-primary bg-primary text-white' : 'border-line text-ink-soft')}>
              {v === 'all' ? 'All sections' : sectionName(pages.find((p) => p.page === v)!)} {count}
            </button>
          )
        })}
      </div>
      <p className="text-xs text-ink-soft">Answer with the buttons under each question. Tap the question itself to see it on the page.</p>
      {!groups.length && <Card className="flex items-center gap-2 p-3 text-sm text-success"><CheckCircle size={20} weight="fill" />Nothing left to answer{only === 'all' ? '' : ' here'}</Card>}
      {groups.map(([name, list]) => (
        <section key={name} aria-label={name} className="space-y-2">
          <h4 className="flex items-center gap-2 text-sm font-semibold">{name}<span className="rounded-full bg-surface-muted px-2 py-0.5 text-xs text-ink-soft">{list.length}</span></h4>
          <ol className="space-y-2">{list.map(row)}</ol>
        </section>
      ))}
      {done.length > 0 && (
        <details className="rounded-xl border border-line">
          <summary className="cursor-pointer px-3 py-2 text-sm font-semibold text-ink-soft">Answered {done.length}</summary>
          <ol className="space-y-2 p-3 pt-1">
            {done.map((i) => {
              const key = issueKey(i), a = answers.get(key)!
              return (
                <li key={key} className="space-y-1.5">
                  <button onClick={() => onSelect(i)} className="block w-full truncate rounded-2xl rounded-tl-sm bg-surface-muted px-3 py-2 text-left text-xs text-ink-soft">{text(i).parts.map((x) => x.t).join('')}</button>
                  <div className="flex items-center justify-end gap-2">
                    {a.resolution.sameAs ? <span className="mr-auto text-xs text-ink-soft">Same answer as above</span> : null}
                    <button onClick={() => onUndo(key)} className="text-xs font-semibold text-primary">Undo</button>
                    <span className="inline-flex max-w-[85%] items-center gap-1.5 rounded-2xl rounded-tr-sm bg-primary px-3 py-1.5 text-sm text-white"><CheckCircle size={16} weight="fill" className="shrink-0" /><span className="truncate">{a.label}</span></span>
                  </div>
                </li>
              )
            })}
          </ol>
        </details>
      )}
    </div>
  )
}
