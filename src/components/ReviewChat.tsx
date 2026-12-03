import { Fragment, useMemo, useState } from 'react'
import { CheckCircle } from '@phosphor-icons/react'
import type { Room } from '../hooks/useStaffData'
import type { ExtractedPage } from '../lib/pdfGrid'
import type { MatchedClass } from '../lib/importMatch'
import { issueKey, sameKey, twinsOf, type Answer, type AnyIssue, type Choice } from '../lib/importReviewState'
import { groupQuestion, placeOf, questionFor, type Question } from '../lib/importQuestions'
import { Button, Card, cx } from './ui'
import { inputCls } from './form'

// What each kind of problem is called in the grouped list.
const KIND: Record<string, string> = {
  room_unknown: 'Room not in the room list', room_ambiguous: 'Room could be several', room_missing: 'No room printed', room_tba: 'Room is TBA',
  room_conflict: 'Room used twice', over_capacity: 'Room too small', section_overlap: 'Section overlaps itself',
  subject_variant: 'Subject spelled differently', subject_unmatched: 'Subject not in the list', legend_not_in_grid: 'Subject not in the timetable',
  hours_units_mismatch: 'Hours do not match units',
  instructor_conflict: 'Instructor in two places', instructor_variant: 'Instructor name differs', instructor_incomplete: 'Instructor name incomplete', instructor_ambiguous: 'Instructor names mixed',
}
const sectionName = (p: ExtractedPage) => (p.section ?? `Page ${p.page}`).replace(/\s*[–-]\s*/, '-')
type Group = { id: string; kind: string; items: AnyIssue[] }

/** The answer buttons for one question: a room picker, suggestion buttons and Keep. */
function Actions({ q, rooms, onPick, mover }: { q: Question; rooms: Room[]; onPick: (c: Choice) => void; mover?: string }) {
  return <>
    {q.actions.map((act) => act.kind === 'room' ? (
      <select key={act.label} aria-label={act.label} value="" onChange={(e) => e.target.value && onPick({ type: 'room', roomId: e.target.value, cellKey: mover })} className={cx(inputCls, 'h-10 w-auto min-w-[10rem] text-sm font-medium')}>
        <option value="">{act.label}…</option>
        {rooms.filter((r) => r.active).map((r) => <option key={r.id} value={r.id}>{r.code} · {r.capacity} seats</option>)}
      </select>
    ) : act.kind === 'suggestion' ? (
      <Button key={act.label} className="h-10 px-3 text-sm" onClick={() => onPick({ type: 'suggestion', value: act.value })}>{act.label}</Button>
    ) : (
      <Button key={act.label} variant="outline" className="h-10 px-3 text-sm" onClick={() => onPick({ type: 'keep' })}>{act.label}</Button>
    ))}
  </>
}

/**
 * The questions as decisions: identical questions (the same printed room, subject hours or name) are one card with the
 * affected classes listed under it. Answers sit inside the card; tapping the question only shows it in the preview.
 */
export function ReviewChat({ issues, pages, pageNo, classes, answers, selected, rooms, roomCode, onAnswer, onAnswerOne, onUndo, onSelect }: {
  issues: AnyIssue[]; pages: ExtractedPage[]; pageNo: number; classes: MatchedClass[]; answers: Map<string, Answer>; selected: string | null
  rooms: Room[]; roomCode: (id: string) => string | undefined
  onAnswer: (i: AnyIssue, c: Choice) => void; onAnswerOne: (i: AnyIssue, c: Choice) => void; onUndo: (key: string) => void; onSelect: (i: AnyIssue) => void
}) {
  const [only, setOnly] = useState<number | 'all'>('all')
  const [by, setBy] = useState<'problem' | 'section'>('problem')
  const [moving, setMoving] = useState<Record<string, string>>({}) // which class of a clash gets the new room
  const pageOf = (i: AnyIssue) => pages.find((p) => p.page === i.page)!
  const open = useMemo(() => issues.filter((i) => !answers.has(issueKey(i))), [issues, answers])
  const idOf = (i: AnyIssue) => (sameKey(i) ?? issueKey(i)) + (by === 'section' ? `|p${i.page}` : '')

  // Decisions: one per fact, however many classes it touches.
  const totalDecisions = new Set(issues.map((i) => sameKey(i) ?? issueKey(i))).size
  const leftDecisions = new Set(open.map((i) => sameKey(i) ?? issueKey(i))).size

  const groups = useMemo(() => {
    const m = new Map<string, Group>()
    for (const i of open) {
      if (only !== 'all' && i.page !== only) continue
      const id = idOf(i), g = m.get(id) ?? { id, kind: KIND[i.code] ?? 'Other', items: [] }
      g.items.push(i); m.set(id, g)
    }
    const red = (g: Group) => g.items.some((i) => i.severity === 'red')
    const list = [...m.values()].map((g) => ({ ...g, items: [...g.items].sort((a, b) => a.page - b.page) }))
    return by === 'section'
      ? list.sort((a, b) => a.items[0].page - b.items[0].page || Number(red(b)) - Number(red(a)))
      : list.sort((a, b) => Number(red(b)) - Number(red(a)) || b.items.length - a.items.length || a.items[0].page - b.items[0].page)
  }, [open, only, by]) // eslint-disable-line react-hooks/exhaustive-deps
  const done = issues.filter((i) => answers.has(issueKey(i)) && (only === 'all' || i.page === only))

  if (!issues.length) return <Card className="flex items-center gap-2 p-3 text-sm text-success"><CheckCircle size={20} weight="fill" />No problems in this file</Card>
  const place = (i: AnyIssue) => placeOf(i, pageOf(i), classes)

  const card = (g: Group) => {
    const lead = g.items[0], n = g.items.length, red = g.items.some((i) => i.severity === 'red')
    const single = questionFor(lead, pageOf(lead), classes, roomCode)
    const parts = n > 1 ? groupQuestion(lead, pageOf(lead)) ?? single.parts : single.parts
    const elsewhere = twinsOf(lead, open).length - (n - 1)
    const mk = single.movable, mover = mk ? (moving[issueKey(lead)] ?? lead.cell_key) : undefined
    return (
      <li key={g.id} className={cx('overflow-hidden rounded-2xl border bg-surface shadow-soft', g.items.some((i) => i.cell_key === selected) ? 'border-primary ring-2 ring-primary' : red ? 'border-danger' : 'border-warning')}>
        <button onClick={() => onSelect(lead)} aria-label="Show in the preview" className="flex w-full items-start gap-3 p-3 text-left text-sm">
          <span className={cx('grid h-7 min-w-7 shrink-0 place-items-center rounded-full px-1.5 text-xs font-bold text-white', red ? 'bg-danger' : 'bg-warning')} title={n > 1 ? `${n} classes` : undefined}>{n > 1 ? n : '!'}</span>
          <span className="min-w-0 leading-relaxed">{parts.map((x, k) => (x.b ? <strong key={k} className="font-semibold">{x.t}</strong> : <span key={k}>{x.t}</span>))}</span>
        </button>
        {mk && (
          <div role="radiogroup" aria-label="Class to move" className="space-y-1.5 border-t border-line px-3 py-2">
            <p className="text-xs font-medium text-ink-soft">Class to move</p>
            {mk.map((m) => (
              <button key={m.cellKey} role="radio" aria-checked={mover === m.cellKey} onClick={() => setMoving((x) => ({ ...x, [issueKey(lead)]: m.cellKey }))}
                className={cx('flex min-h-10 w-full items-center gap-2 rounded-xl border px-3 py-1.5 text-left text-sm', mover === m.cellKey ? 'border-primary bg-primary/10 font-semibold text-primary' : 'border-line')}>
                <span className={cx('h-4 w-4 shrink-0 rounded-full border', mover === m.cellKey ? 'border-4 border-primary' : 'border-line')} />{m.label}
              </button>
            ))}
          </div>
        )}
        {n > 1 && (
          <div className="space-y-1 border-t border-line px-3 py-2 text-sm">
            <details>
              <summary className="cursor-pointer font-medium text-ink-soft">Used in {n} classes</summary>
              <ul className="mt-1 space-y-0.5">{g.items.map((i) => <li key={issueKey(i)}><button onClick={() => onSelect(i)} className={cx('w-full rounded px-1 py-0.5 text-left text-xs hover:bg-surface-muted', selected === i.cell_key && 'bg-primary/10 font-semibold')}>{place(i)}</button></li>)}</ul>
            </details>
            <details>
              <summary className="cursor-pointer font-medium text-ink-soft">It’s different for some classes</summary>
              <ul className="mt-1 space-y-2">{g.items.map((i) => (
                <li key={issueKey(i)} className="space-y-1 rounded-xl bg-surface-muted p-2">
                  <p className="text-xs">{place(i)}</p>
                  <div className="flex flex-wrap justify-end gap-2"><Actions q={questionFor(i, pageOf(i), classes, roomCode)} rooms={rooms} onPick={(c) => onAnswerOne(i, c)} /></div>
                </li>
              ))}</ul>
            </details>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface-muted px-3 py-2">
          <span className="mr-auto text-xs font-medium text-ink-soft">{n > 1 ? `Answers all ${n}` : ''}{elsewhere > 0 ? `${n > 1 ? ' · ' : ''}also ${elsewhere} in other sections` : ''}</span>
          <Actions q={single} rooms={rooms} mover={mover} onPick={(c) => onAnswer(lead, c)} />
        </div>
      </li>
    )
  }

  const heading = (g: Group, k: number) => {
    const first = k === 0 || groups[k - 1].kind !== g.kind
    return by === 'problem' && first ? <li role="presentation" className="list-none pt-1 text-sm font-semibold">{g.kind}</li> : null
  }
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <p className="text-sm font-semibold">{leftDecisions ? `${leftDecisions} ${leftDecisions === 1 ? 'decision' : 'decisions'} left` : 'All decisions made'}<span className="font-normal text-ink-soft"> · {open.length} {open.length === 1 ? 'class' : 'classes'} to settle</span></p>
        <div role="progressbar" aria-label="Decisions made" aria-valuemin={0} aria-valuemax={totalDecisions} aria-valuenow={totalDecisions - leftDecisions} className="h-2 overflow-hidden rounded-full bg-surface-muted">
          <div className="h-full rounded-full bg-success transition-[width]" style={{ width: `${totalDecisions ? ((totalDecisions - leftDecisions) / totalDecisions) * 100 : 100}%` }} />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Section" value={only} onChange={(e) => setOnly(e.target.value === 'all' ? 'all' : Number(e.target.value))} className={cx(inputCls, 'h-10 w-auto min-w-[10rem] text-sm')}>
          <option value="all">All sections · {open.length}</option>
          {pages.map((p) => { const c = open.filter((i) => i.page === p.page).length; return c || only === p.page ? <option key={p.page} value={p.page}>{sectionName(p)} · {c}</option> : null })}
        </select>
        <div role="group" aria-label="Group by" className="inline-flex rounded-full bg-surface-muted p-1 text-xs font-semibold">
          {(['problem', 'section'] as const).map((v) => <button key={v} aria-pressed={by === v} onClick={() => setBy(v)} className={cx('h-8 rounded-full px-3', by === v ? 'bg-surface text-primary shadow-soft' : 'text-ink-soft')}>{v === 'problem' ? 'By problem' : 'By section'}</button>)}
        </div>
      </div>
      <p className="text-xs text-ink-soft">Answer with the buttons on each card. Tap the question to see it in the preview.</p>
      {!groups.length && <Card className="flex items-center gap-2 p-3 text-sm text-success"><CheckCircle size={20} weight="fill" />Nothing left to answer{only === 'all' ? '' : ' here'}</Card>}
      <ol className="space-y-2">
        {groups.map((g, k) => <Fragment key={g.id}>{heading(g, k)}{card(g)}</Fragment>)}
      </ol>
      {done.length > 0 && (
        <details className="rounded-xl border border-line">
          <summary className="cursor-pointer px-3 py-2 text-sm font-semibold text-ink-soft">Answered {done.length}</summary>
          <ol className="space-y-2 p-3 pt-1">
            {done.map((i) => {
              const key = issueKey(i), a = answers.get(key)!
              return (
                <li key={key} className="space-y-1.5">
                  <button onClick={() => onSelect(i)} className="block w-full truncate rounded-2xl rounded-tl-sm bg-surface-muted px-3 py-2 text-left text-xs text-ink-soft">{place(i)}</button>
                  <div className="flex items-center justify-end gap-2">
                    {a.resolution.sameAs ? <span className="mr-auto text-xs text-ink-soft">Same answer as another class</span> : null}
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
