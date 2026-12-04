import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, FilePdf, Stack } from '@phosphor-icons/react'
import type { Room } from '../hooks/useStaffData'
import { useImportChat, useLearning, type ReviewAnswer, type ReviewIssue } from '../hooks/useSchedule'
import { aliasesFromRules, autoAnswers, learnedNotes, rulesFromAnswers } from '../lib/importLearning'
import { FunctionError } from '../lib/functions'
import { planCommand, type Rule } from '../lib/importCommand'
import { ReviewTyping, type ChatEntry } from './ReviewTyping'
import type { PreviewRow } from '../../supabase/functions/_shared/schedule.ts'
import type { ExtractedPage } from '../lib/pdfGrid'
import { buildImport, type MatchedClass } from '../lib/importMatch'
import { cellMarks, diffImport } from '../lib/importDiff'
import { layoutSheet, sheetSvg } from '../lib/importLayout'
import { buildReport, where } from '../lib/importReport'
import { renderPageImages } from '../lib/pdfRead'
import { applyAnswer, applyAnswerToAll, issueKey, reviewIssues, twinsOf, type Answer, type AnyIssue, type Choice } from '../lib/importReviewState'
import { ImportReportPrint } from './ImportReportPrint'
import { ReviewChat } from './ReviewChat'
import { Button, Card, cx } from './ui'
import { useAuth } from '../lib/auth'
import { inputCls } from './form'

export type ReviewResult = { rows: PreviewRow[]; extracted: ExtractedPage[]; issues: ReviewIssue[]; answers: ReviewAnswer[]; rules: Rule[]
  classes: MatchedClass[]; changes: { at: string; what: string }[] }

// Fields a typed correction may change; anything else on a class stays exactly as imported.
const EDITABLE = ['roomId', 'subjectCode', 'subjectTitle', 'instructor'] as const
type Override = Partial<Pick<MatchedClass, (typeof EDITABLE)[number]>>
type Tab = 'problems' | 'preview'

const toRows = (cs: MatchedClass[], pages: ExtractedPage[]): PreviewRow[] => cs.flatMap((c) => {
  const page = pages.find((p) => p.page === c.page)
  const subject = page?.legend.find((row) => row.code === c.subjectCode)
  return c.days.map((day) => ({
    subject: (c.subjectTitle ?? c.subjectText).slice(0, 120), course_code: c.subjectCode ?? '', units: subject?.units ?? null,
    day, start: c.start, end: c.end, room_id: c.roomId, room_text: c.roomText ?? '', section: c.section,
    program: page?.program ?? '', year: page?.year ?? '', adviser: page?.adviser ?? '', student_count: page?.students ?? null,
    ...(c.kind === 'practicum' && { no_room: true }),
    instructor: c.instructor ?? c.instructorText, confidence: 'high' as const, problems: [],
  }))
})

/** Side-by-side review of a digital PDF: original page, imported page and the list of problems to answer. Nothing is saved here. */
export function ImportReview({ file, pages, rooms, onContinue, onCancel }: { file: File; pages: ExtractedPage[]; rooms: Room[]; onContinue: (r: ReviewResult) => void; onCancel: () => void }) {
  const aliasesQ = useLearning()
  const caps = useMemo(() => rooms.filter((r) => r.active).map((r) => ({ id: r.id, code: r.code, capacity: r.capacity })), [rooms])
  const refs = useMemo(() => rooms.filter((r) => r.active).map((r) => ({ id: r.id, name: r.name, code: r.code, short_code: r.short_code })), [rooms])
  // The picker offers only the head's own department rooms and shared rooms; matching still knows every room.
  const { profile } = useAuth()
  const pickRooms = useMemo(() => rooms.filter((r) => r.active && (r.designation === 'shared' || (!!profile?.department_id && r.owner_department_id === profile.department_id))), [rooms, profile?.department_id])
  const codeOf = useMemo(() => { const m = new Map(rooms.map((r) => [r.id, r.code])); return (id: string) => m.get(id) }, [rooms])
  // Saved names, subjects and room rules are applied before matching; what was used is listed in the review.
  const matched = useMemo(() => (aliasesQ.data ? buildImport(pages, refs, [...aliasesQ.data.aliases, ...aliasesFromRules(aliasesQ.data.rules, caps)]) : null), [aliasesQ.data, pages, refs, caps])

  const [classes, setClasses] = useState<MatchedClass[]>([])
  const [answers, setAnswers] = useState<Map<string, Answer>>(new Map())
  useEffect(() => {
    if (!matched || !aliasesQ.data) return
    // Saved "keep as printed" rules answer their questions up front; each shows as a saved answer the head can undo.
    const first = reviewIssues(pages, matched.classes, matched.issues, new Map(), caps).all
    setClasses(matched.classes); setOverrides(new Map())
    const now = new Date().toISOString()
    setAnswers(new Map(autoAnswers(first, aliasesQ.data.rules).map((a) => [a.key, { ...a, at: now }])))
  }, [matched, aliasesQ.data, pages, caps])
  const [pageNo, setPageNo] = useState(pages[0]?.page ?? 1)
  const [selected, setSelected] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('problems')
  const [overlay, setOverlay] = useState(false)
  const [images, setImages] = useState<Map<number, string>>(new Map())
  const [printing, setPrinting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [log, setLog] = useState<(ChatEntry & { snapshot?: MatchedClass[] })[]>([])
  const [overrides, setOverrides] = useState<Map<string, Override>>(new Map())
  const [rules, setRules] = useState<Rule[]>([])
  const [note, setNote] = useState<{ text: string; key: string } | null>(null)
  const [view, setView] = useState<'pdf' | 'imported'>('pdf')
  const chat = useImportChat()

  const state = useMemo(() => (matched ? reviewIssues(pages, classes, matched.issues, answers, caps) : null), [matched, pages, classes, answers, caps])
  const nameOf = useMemo(() => { const m = new Map(rooms.map((r) => [r.id, r.name])); return (id: string) => m.get(id) }, [rooms])
  const diffs = useMemo(() => diffImport(pages, classes, codeOf, nameOf), [pages, classes, codeOf, nameOf])
  const resolvedCells = useMemo(() => new Set([...answers.values()].map((a) => a.cell_key)), [answers])
  const marks = useMemo(() => cellMarks(diffs, state?.open ?? [], resolvedCells), [diffs, state, resolvedCells])
  const page = pages.find((p) => p.page === pageNo)!
  const sheet = useMemo(() => layoutSheet(page, classes, codeOf), [page, classes, codeOf])
  const report = useMemo(() => buildReport(pages, (state?.open ?? []) as never, diffs, { file: file.name }), [pages, state, diffs, file.name])
  const numbers = report.numbers.get(pageNo) ?? new Map<string, number>()

  // The original page image is drawn once per page, when first shown.
  useEffect(() => {
    if (images.has(pageNo)) return
    let live = true
    renderPageImages(file, [pageNo]).then((m) => live && setImages((x) => new Map([...x, ...m]))).catch(() => setError('The page image could not be drawn.'))
    return () => { live = false }
  }, [file, pageNo, images])

  if (aliasesQ.isError) return <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-danger">Saved answers could not be loaded. Try again.</p>
  if (!state || !matched) return <Card className="p-4 text-sm text-ink-soft">Matching subjects, rooms and instructors…</Card>

  const order = [...state.open].sort((a, b) => a.page - b.page || (a.severity === b.severity ? 0 : a.severity === 'red' ? -1 : 1))
  const here = state.all.filter((i) => i.page === pageNo)
  const go = (i: AnyIssue) => { setPageNo(i.page); setSelected(i.cell_key) }
  const step = (dir: 1 | -1) => {
    if (!order.length) return
    const at = order.findIndex((i) => i.cell_key === selected && i.page === pageNo)
    go(order[(at + dir + order.length) % order.length])
  }
  const answer = (i: AnyIssue, c: Choice) => {
    try {
      // The same question elsewhere in the file (same room text, subject hours or name) is answered the same way.
      const r = applyAnswerToAll(classes, i, c, caps, state.open)
      const at = new Date().toISOString()
      setClasses(r.classes); setAnswers((m) => { const n = new Map(m); r.answers.forEach((a) => n.set(a.key, { ...a, at })); return n }); setError(null)
      setNote(r.answers.length > 1 ? { key: r.answers[0].key, text: `${i.extracted_value ? `“${i.extracted_value}” ` : ''}→ ${r.answers[0].label} for ${r.answers.length} classes.` } : null)
    } catch (e) { setError((e as Error).message) }
  }
  const answerOne = (i: AnyIssue, c: Choice) => {
    try {
      const r = applyAnswer(classes, i, c, caps)
      setClasses(r.classes); setAnswers((m) => new Map(m).set(r.answer.key, { ...r.answer, at: new Date().toISOString() })); setError(null); setNote(null)
    } catch (e) { setError((e as Error).message) }
  }
  const undo = (key: string) => {
    // Undo replays every other answer on the original match so the classes stay consistent.
    // Typed changes are kept as overrides, so undoing a button answer never loses them.
    const keep = [...answers.values()].filter((a) => a.key !== key && a.resolution.sameAs !== key)
    let cs = matched.classes.map((c) => ({ ...c, ...overrides.get(c.cellKey) }))
    const next = new Map<string, Answer>()
    for (const a of keep) {
      const iss = reviewIssues(pages, cs, matched.issues, next, caps).all.find((x) => issueKey(x) === a.key)
      if (!iss) continue
      if (a.resolution.typed || a.resolution.rule || a.resolution.learned) { next.set(a.key, a); continue }
      const ch: Choice = a.status === 'dismissed' ? { type: 'keep' } : a.resolution.room ? { type: 'room', roomId: rooms.find((r) => r.code === a.resolution.room)!.id, cellKey: a.resolution.moved as string | undefined } : { type: 'suggestion', value: a.label }
      const r = applyAnswer(cs, iss, ch, caps); cs = r.classes; next.set(a.key, r.answer)
    }
    setClasses(cs); setAnswers(next); setNote(null)
  }
  const sectionsWith = new Set(order.map((i) => i.page))
  const finish = () => onContinue({
    rows: toRows(classes, pages), extracted: pages,
    issues: state.all.map((i) => ({ page: i.page, cell_key: i.cell_key, field: i.field, severity: i.severity, code: i.code, message: i.message, extracted_value: i.extracted_value, imported_value: i.imported_value, suggestions: i.suggestions })),
    answers: [...answers.values()].map(({ cell_key, field, code, status, label, resolution, alias }) => ({ cell_key, field, code, status, label, resolution, alias })),
    rules: [...rules, ...rulesFromAnswers([...answers.values()], state.all, aliasesQ.data?.rules ?? [])],
    classes,
    // One line per answer, oldest first, for the change log of the approved report.
    changes: [...answers.values()].sort((a, b) => (a.at ?? '').localeCompare(b.at ?? '')).map((a) => {
      const pg = pages.find((x) => `p${x.page}` === a.cell_key.split(':')[0])
      return { at: a.at ?? '', what: `${pg ? (pg.section ?? '').replace(/\s*[–-]\s*/, '-') + ' · ' + where(pg, a.cell_key) : a.cell_key}: ${a.label}` }
    }),
  })
  // Typed corrections: AI command -> preview of exact changes -> applied only on Confirm.
  let nextId = log.length ? log[log.length - 1].id + 1 : 1
  const say = (e: ChatEntry & { snapshot?: MatchedClass[] }) => setLog((l) => [...l, e])
  const context = {
    sections: pages.map((p) => (p.section ?? '').replace(/\s*[\u2013-]\s*/, '-')).filter(Boolean),
    subjects: [...new Map(pages.flatMap((p) => p.legend.map((l) => [l.code, { code: l.code, title: l.title }] as const))).values()],
    rooms: rooms.filter((r) => r.active).map((r) => r.code),
  }
  const send = (text: string) => {
    const at = nextId++
    say({ id: at, who: 'you', text })
    const snapshot = classes, open = state.open
    chat.mutate({ text, context }, {
      onSuccess: ({ command }) => {
        const plan = planCommand(command, { pages, classes: snapshot, rooms: caps, open })
        say(plan.ok ? { id: at + 1, who: 'preview', plan, state: 'open', snapshot } : { id: at + 1, who: 'roomwise', text: plan.reply })
      },
      onError: (e) => say({ id: at + 1, who: 'roomwise', text: e instanceof FunctionError ? e.message : 'That did not work. The answer buttons still work.' }),
    })
  }
  const confirmPlan = (id: number) => {
    const e = log.find((x) => x.id === id)
    if (!e || e.who !== 'preview' || e.state !== 'open' || !e.snapshot) return
    const r = e.plan.apply()
    // Only the fields this command changed are copied onto the current classes, so later answers are not undone.
    const changed = new Map<string, Override>()
    r.classes.forEach((c, k) => {
      const before = e.snapshot![k], o: Override = {}
      for (const f of EDITABLE) if (c[f] !== before[f]) (o as Record<string, unknown>)[f] = c[f]
      if (Object.keys(o).length) changed.set(c.cellKey, o)
    })
    setClasses((cs) => cs.map((c) => (changed.has(c.cellKey) ? { ...c, ...changed.get(c.cellKey) } : c)))
    setOverrides((m) => { const n = new Map(m); changed.forEach((o, k) => n.set(k, { ...n.get(k), ...o })); return n })
    setAnswers((m) => { const n = new Map(m); r.answers.forEach((a) => n.set(a.key, { ...a, at: new Date().toISOString(), resolution: { ...a.resolution, typed: true } })); return n })
    if (r.rule) setRules((x) => [...x, r.rule!])
    setLog((l) => l.map((x) => (x.id === id ? { ...x, state: 'applied' as const } : x)))
  }
  const cancelPlan = (id: number) => setLog((l) => l.map((x) => (x.id === id && x.who === 'preview' ? { ...x, state: 'cancelled' as const } : x)))
  const printReport = async () => {
    const need = report.sections.map((s) => s.page).filter((n) => !images.has(n))
    if (need.length) setImages(new Map([...images, ...(await renderPageImages(file, need))]))
    setPrinting(true)
    requestAnimationFrame(() => requestAnimationFrame(() => { window.print(); setPrinting(false) }))
  }

  const pick = (key: string | null) => { if (key) { setSelected(key); const i = here.find((x) => x.cell_key === key); if (i) setTab('problems') } }
  const show = (i: AnyIssue) => { go(i); if (window.matchMedia('(max-width: 1023px)').matches) setTab('preview') }
  const select = selected ? `[data-review] [data-cell="${CSS.escape(selected)}"] rect{stroke:#2148DB;stroke-width:3}` : ''

  return (
    <div className="space-y-3" data-review>
      <style>{select}</style>
      {/* Summary bar: counts, section, previous and next problem, overlay, report */}
      <Card className="flex flex-wrap items-center gap-2 p-3">
        <span className="rounded-full bg-danger/10 px-2.5 py-1 text-xs font-semibold text-danger">{state.red} must fix</span>
        <span className="rounded-full bg-accent-light px-2.5 py-1 text-xs font-semibold text-warning">{state.yellow} to check</span>
        <span className="rounded-full bg-success/10 px-2.5 py-1 text-xs font-semibold text-success">{answers.size} answered</span>
        <select aria-label="Section" value={pageNo} onChange={(e) => { setPageNo(Number(e.target.value)); setSelected(null) }} className={cx(inputCls, 'w-auto min-w-[9rem]')}>
          {pages.map((p) => <option key={p.page} value={p.page}>{(p.section ?? `Page ${p.page}`).replace(/\s*[–-]\s*/, '-')}{sectionsWith.has(p.page) ? ' •' : ''}</option>)}
        </select>
        <div className="flex gap-1">
          <button aria-label="Previous problem" onClick={() => step(-1)} disabled={!order.length} className="press grid h-10 w-10 place-items-center rounded-full border border-line disabled:opacity-40"><ArrowLeft size={18} /></button>
          <button aria-label="Next problem" onClick={() => step(1)} disabled={!order.length} className="press grid h-10 w-10 place-items-center rounded-full border border-line disabled:opacity-40"><ArrowRight size={18} /></button>
        </div>
        <button onClick={() => setOverlay((v) => !v)} aria-pressed={overlay} className={cx('press inline-flex h-10 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold', overlay ? 'border-primary bg-primary/10 text-primary' : 'border-line')}><Stack size={18} />Overlay</button>
        <button onClick={() => void printReport()} className="press inline-flex h-10 items-center gap-1.5 rounded-full border border-line px-3 text-sm font-semibold"><FilePdf size={18} />Comparison PDF</button>
      </Card>

      <div role="tablist" aria-label="Review panels" className="grid grid-cols-2 rounded-full bg-surface-muted p-1 lg:hidden">
        {(['problems', 'preview'] as Tab[]).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cx('h-10 rounded-full text-sm font-semibold', tab === t ? 'bg-surface text-primary shadow-soft' : 'text-ink-soft')}>
            {{ problems: `Questions${state.open.length ? ` ${state.open.length}` : ''}`, preview: 'Preview' }[t]}
          </button>
        ))}
      </div>

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start lg:gap-4">
        <section aria-label="Problems" className={cx(tab === 'problems' ? 'block' : 'hidden', 'space-y-3 lg:order-2 lg:block')}>
          <h3 className="text-sm font-semibold text-ink-soft">Questions</h3>
          {(() => {
            const notes = learnedNotes(matched.learned, aliasesQ.data?.aliases ?? [], codeOf)
            return notes.length > 0 && (
              <details className="rounded-xl bg-success/10 px-3 py-2 text-sm">
                <summary className="cursor-pointer font-semibold text-success">Used {notes.length} saved {notes.length === 1 ? 'answer' : 'answers'}</summary>
                <ul className="mt-1 space-y-0.5 text-ink-soft">{notes.map((n) => <li key={n.cell_key + n.text}>{n.text} · {n.when}</li>)}</ul>
              </details>
            )
          })()}
          {note && (
            <div role="status" className="flex items-center gap-2 rounded-xl bg-success/10 px-3 py-2 text-sm font-medium text-success">
              <span className="min-w-0 flex-1">Set {note.text}</span>
              <button onClick={() => undo(note.key)} className="shrink-0 font-semibold underline">Undo</button>
            </div>
          )}
          <ReviewChat issues={state.all} pages={pages} pageNo={pageNo} classes={classes} answers={answers} selected={selected} rooms={pickRooms} roomCode={codeOf}
            onAnswer={answer} onAnswerOne={answerOne} onUndo={undo} onSelect={show} />
          <ReviewTyping log={log} busy={chat.isPending} onSend={send} onConfirm={confirmPlan} onCancel={cancelPlan} />
        </section>

        <section aria-label="Preview" className={cx(tab === 'preview' ? 'block' : 'hidden', 'mt-3 lg:sticky lg:top-3 lg:order-1 lg:mt-0 lg:block')}>
          <div className="mb-1 flex items-center justify-between gap-2">
            <div role="tablist" aria-label="Preview of" className="inline-flex rounded-full bg-surface-muted p-1">
              {(['pdf', 'imported'] as const).map((v) => (
                <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)} className={cx('h-9 rounded-full px-3 text-sm font-semibold', view === v ? 'bg-surface text-primary shadow-soft' : 'text-ink-soft')}>{v === 'pdf' ? 'In the PDF' : 'Imported'}</button>
              ))}
            </div>
            <span className="truncate text-xs text-ink-soft">{(page.section ?? `Page ${page.page}`).replace(/\s*[–-]\s*/, '-')}</span>
          </div>
          {view === 'pdf' ? (
            <div aria-label="In the PDF" className="relative overflow-hidden rounded-xl border border-line bg-white" style={{ aspectRatio: `${page.width} / ${page.height}` }}>
              {images.get(pageNo) ? <img src={images.get(pageNo)} alt={`Original page ${pageNo}`} className="absolute inset-0 h-full w-full" /> : <div className="absolute inset-0 animate-pulse bg-surface-muted" />}
              {overlay && sheet && <div className="pointer-events-none absolute inset-0 opacity-50 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: sheetSvg(sheet, marks) }} />}
              {page.classes.map((c) => {
                const m = marks.get(c.cellKey), n = numbers.get(c.cellKey)
                return (
                  <button key={c.cellKey} aria-label={`${c.subjectText}, ${where(page, c.cellKey)}`} onClick={() => pick(c.cellKey)}
                    className={cx('absolute rounded-sm', selected === c.cellKey ? 'ring-[3px] ring-primary' : m && m !== 'green' ? (m === 'red' ? 'ring-2 ring-danger' : 'ring-2 ring-warning') : 'hover:ring-2 hover:ring-primary/40')}
                    style={{ left: `${(c.box.x0 / page.width) * 100}%`, top: `${(c.box.y0 / page.height) * 100}%`, width: `${((c.box.x1 - c.box.x0) / page.width) * 100}%`, height: `${((c.box.y1 - c.box.y0) / page.height) * 100}%` }}>
                    {n && <span className={cx('absolute -left-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full text-[11px] font-bold text-white', m === 'red' ? 'bg-danger' : 'bg-warning')}>{n}</span>}
                  </button>
                )
              })}
            </div>
          ) : (
            <div aria-label="Imported" className="overflow-hidden rounded-xl border border-line bg-white [&_[data-cell]]:cursor-pointer [&>svg]:h-auto [&>svg]:w-full" style={{ aspectRatio: `${page.width} / ${page.height}` }}
              onClick={(e) => pick((e.target as Element).closest('[data-cell]')?.getAttribute('data-cell') ?? null)}
              dangerouslySetInnerHTML={{ __html: sheet ? sheetSvg(sheet, marks, numbers) : '' }} />
          )}
        </section>
      </div>

      {error && <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-danger">{error}</p>}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button className="sm:flex-1" disabled={state.open.length > 0} onClick={finish}>{state.open.length ? `${state.open.length} left to answer` : 'Continue to check'}</Button>
        <Button variant="ghost" onClick={onCancel}>Start over</Button>
      </div>
      {printing && <ImportReportPrint report={report} pages={pages} sheets={pages.map((p) => layoutSheet(p, classes, codeOf))} images={images} marks={marks} />}
    </div>
  )
}
