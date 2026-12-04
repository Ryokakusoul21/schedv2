import { LEVELS } from '../lib/academic'
import { useMemo, useState, type ReactNode } from 'react'
import { CheckCircle, FilePdf, Robot, Trash, WarningCircle } from '@phosphor-icons/react'
import { useAuth } from '../lib/auth'
import { FunctionError } from '../lib/functions'
import { useCalendar, useRoomList, useScheduleFaculty } from '../hooks/useStaffData'
import { useCancelImport, useConfirmImport, useParseScheduleFile, useSaveReview, useStageImport, type ImportResult, type RowAnalysis } from '../hooks/useSchedule'
import type { PreviewRow } from '../../supabase/functions/_shared/schedule.ts'
import { ImportReview, type ReviewResult } from './ImportReview'
import { looksScanned, readSchedulePdf, renderPageImages } from '../lib/pdfRead'
import { cellMarks, diffImport } from '../lib/importDiff'
import { layoutSheet } from '../lib/importLayout'
import { buildReport } from '../lib/importReport'
import { ImportReportPrint } from './ImportReportPrint'
import type { ExtractedPage } from '../lib/pdfGrid'
import { Button, Card, cx } from './ui'
import { FileDrop } from './FileDrop'
import { detectFile, KIND_LABEL } from '../lib/fileKind'
import { FormError, inputCls } from './form'
import { fmtDay } from '../lib/format'
import { matchFaculty } from '../lib/importMatch'

// Schedules come only from a PDF or a photo (Excel, CSV and manual entry removed 2026-11-27).
type Kind = 'pdf' | 'photo'
type Row = PreviewRow & { key: string }
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const keyed = (rows: PreviewRow[]): Row[] => rows.map((r) => ({ ...r, key: crypto.randomUUID() }))

export function ScheduleImport({ onClose }: { onClose: () => void }) {
  const { profile } = useAuth()
  const cal = useCalendar()
  const roomsQ = useRoomList()
  const facultyQ = useScheduleFaculty(profile?.department_id)
  const parse = useParseScheduleFile()
  const stage = useStageImport()
  const confirm = useConfirmImport()
  const cancel = useCancelImport()
  const saveReview = useSaveReview()

  const semesters = useMemo(() => (cal.data ?? []).filter((c) => c.kind === 'semester'), [cal.data])
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' })
  const defaultSem = semesters.find((s) => s.start_date <= today && s.end_date >= today) ?? semesters.find((s) => s.start_date > today) ?? semesters[semesters.length - 1]

  const [step, setStep] = useState<'choose' | 'review' | 'preview' | 'done'>('choose')
  const [semester, setSemester] = useState('')
  const sem = semester || defaultSem?.id || ''
  const [kind, setKind] = useState<Kind>('pdf')
  const [pdf, setPdf] = useState<{ file: File; pages: ExtractedPage[] } | null>(null)
  const [review, setReview] = useState<ReviewResult | null>(null)
  const [reading, setReading] = useState(false)
  const [report, setReport] = useState<ReactNode>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [notes, setNotes] = useState<string[]>([])
  const [aiRead, setAiRead] = useState(false)
  const [importId, setImportId] = useState<string | null>(null)
  const [analysis, setAnalysis] = useState<RowAnalysis[] | null>(null)
  const [dirty, setDirty] = useState(true)
  const [readError, setReadError] = useState<string | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)

  const linkedRows = useMemo(() => rows.map((r) => {
    if (r.faculty_id !== undefined) return r
    const match = matchFaculty(r.instructor, facultyQ.data ?? [])
    return { ...r, faculty_id: match.facultyId, faculty_match: match.status }
  }), [rows, facultyQ.data])

  const roomLabel = (id: string) => { const r = roomsQ.data?.find((x) => x.id === id); return r ? `${r.name}${r.owner_department_id && r.owner_department_id !== profile?.department_id ? ' — needs approval' : ''}` : '' }

  const begin = (k: Kind, parsed: PreviewRow[], n: string[] = [], ai = false) => {
    setKind(k); setRows(keyed(parsed)); setNotes(n); setAiRead(ai)
    setImportId(null); setAnalysis(null); setDirty(true); setStep('preview')
  }

  // A digital PDF is read from its table lines and reviewed side by side; a photo or a scanned PDF goes to the AI reader,
  // which refuses files that are not class schedules.
  const onFile = async (file: File) => {
    setReadError(null); parse.reset(); setReview(null)
    const k = await detectFile(file)
    if (k !== 'pdf' && k !== 'photo') return setReadError('Upload a PDF or a photo of the class schedule.')
    const ai = () => parse.mutate(file, {
      onSuccess: (r) => (r.rows.length ? begin(k, r.rows, r.notes, true) : setReadError('No classes found in this file.')),
    })
    if (k === 'photo') return ai()
    setReading(true)
    try {
      const pages = await readSchedulePdf(file)
      if (looksScanned(pages)) return ai()
      setKind('pdf'); setPdf({ file, pages }); setStep('review')
    } catch (e) { setReadError(/^This PDF has/.test((e as Error).message) ? (e as Error).message : 'That PDF could not be read. It may be damaged.') }
    finally { setReading(false) }
  }

  const edit = (key: string, patch: Partial<PreviewRow>) => { setRows((x) => x.map((r) => (r.key === key ? { ...r, ...patch } : r))); setDirty(true) }

  const check = () => stage.mutate({ importId, kind, semester: sem, rows: linkedRows }, { onSuccess: (s) => {
    setImportId(s.id); setAnalysis(s.analysis); setDirty(false)
    // The review (what was read, every flag and the head's answers) is stored once, with the first staged import.
    if (review && !importId) saveReview.mutate({ importId: s.id, extracted: review.extracted, fileName: pdf?.file.name ?? 'schedule.pdf', issues: review.issues, answers: review.answers, rules: review.rules })
  } })
  const errorsAnywhere = analysis?.some((a) => a.errors.length > 0) ?? false
  // A reviewed PDF can be confirmed only once its review (questions and answers) is stored; the database checks the answers too.
  const reviewSaved = !review || saveReview.isSuccess
  const canConfirm = !!importId && !dirty && !errorsAnywhere && rows.length > 0 && reviewSaved
  const saveAgain = () => importId && review && saveReview.mutate({ importId, extracted: review.extracted, fileName: pdf?.file.name ?? 'schedule.pdf', issues: review.issues, answers: review.answers, rules: review.rules })

  // The approved comparison report: every question with its result, what changed, and the change log; printed with the browser.
  const printApproved = async () => {
    if (!review || !pdf) return
    const codeOf = (id: string) => roomsQ.data?.find((r) => r.id === id)?.code
    const nameOf = (id: string) => roomsQ.data?.find((r) => r.id === id)?.name
    const diffs = diffImport(review.extracted, review.classes, codeOf, nameOf)
    const ans = new Map(review.answers.map((a) => [`${a.cell_key}|${a.field}|${a.code}`, a]))
    const issues = review.issues.map((i) => { const a = ans.get(`${i.cell_key}|${i.field}|${i.code}`); return { ...i, status: a?.status ?? 'open' as const, resolution: a?.status === 'resolved' ? a.label ?? null : null } })
    const at = (iso: string) => (iso ? new Date(iso).toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' }) : '')
    const r = buildReport(review.extracted, issues, diffs, { final: true, file: pdf.file.name, changes: review.changes.map((c) => ({ at: at(c.at), who: profile?.full_name ?? 'Head of Department', what: c.what })) })
    const images = await renderPageImages(pdf.file, r.sections.map((s) => s.page))
    const marks = cellMarks(diffs, [], new Set(review.answers.map((a) => a.cell_key)))
    setReport(<ImportReportPrint report={r} pages={review.extracted} sheets={review.extracted.map((p) => layoutSheet(p, review.classes, codeOf))} images={images} marks={marks} />)
    requestAnimationFrame(() => requestAnimationFrame(() => { window.print(); setReport(null) }))
  }

  const startOver = () => { if (importId) cancel.mutate(importId); setStep('choose'); setRows([]); setImportId(null); setAnalysis(null); setPdf(null); setReview(null) }
  const finish = () => confirm.mutate(importId!, { onSuccess: (r) => { setResult(r); setStep('done') } })

  const totals = (analysis ?? []).reduce((t, a) => ({ occ: t.occ + a.occurrences, disp: t.disp + a.displaces, conf: t.conf + a.conflicts, appr: t.appr + (a.needs_approval ? 1 : 0) }), { occ: 0, disp: 0, conf: 0, appr: 0 })

  // ------------------------------------------------ choose ------------------------------------------------
  if (step === 'choose') {
    return (
      <div className="space-y-4">
        <Card className="space-y-3 p-4">
          <h3 className="font-semibold">Import your class schedule</h3>
          {!semesters.length ? (
            <p className="rounded-xl bg-accent-light p-3 text-sm text-warning">No semester on the calendar yet. Ask the registrar.</p>
          ) : (
            <label className="block text-sm font-medium">Semester
              <select value={sem} onChange={(e) => setSemester(e.target.value)} className={`${inputCls} mt-1`}>
                {semesters.map((s) => <option key={s.id} value={s.id}>{LEVELS.find(l => l.v === (s.level ?? 'college'))?.label} · {s.label} ({fmtDay(s.start_date)} – {fmtDay(s.end_date)})</option>)}
              </select>
            </label>
          )}
          <p className="text-sm text-ink-soft">Every week of the semester, skipping exam weeks. You review before saving.</p>
        </Card>

        <FileDrop hint="PDF or photo of the schedule" busy={reading ? 'Reading the PDF…' : parse.isPending ? 'Reading your file…' : null} disabled={!sem} onFile={(f) => void onFile(f)} />
        {readError && <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-danger">{readError}</p>}
        {parse.isError && (
          <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-danger">{parse.error instanceof FunctionError ? parse.error.message : 'That file could not be read.'}</p>
        )}
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
      </div>
    )
  }

  // ------------------------------------------------ review ------------------------------------------------
  if (step === 'review' && pdf) {
    return <ImportReview file={pdf.file} pages={pdf.pages} rooms={roomsQ.data ?? []} onCancel={startOver}
      onContinue={(r) => { setReview(r); begin('pdf', r.rows) }} />
  }

  // ------------------------------------------------ done ------------------------------------------------
  if (step === 'done' && result) {
    return (
      <Card className="space-y-3 p-4">
        <div className="flex items-center gap-2 text-lg font-semibold"><CheckCircle size={24} weight="fill" className="text-success" />{result.created} reservations created</div>
        <ul className="space-y-1 text-sm text-ink-soft">
          {result.pending_approval > 0 && <li>{result.pending_approval} are waiting for approval from the owning department’s head. They decide each class once for the whole semester.</li>}
          {result.displaced > 0 && <li>{result.displaced} ad hoc booking{result.displaced === 1 ? ' was' : 's were'} replaced because class schedules take priority. Their owners were notified.</li>}
          {result.calendar_skipped > 0 && <li>{result.calendar_skipped} date{result.calendar_skipped === 1 ? '' : 's'} skipped (exam weeks).</li>}
          {result.skipped.length > 0 && <li className="text-warning">{result.skipped.length} date{result.skipped.length === 1 ? '' : 's'} skipped because another class or event already holds the room.</li>}
        </ul>
        {result.skipped.length > 0 && (
          <ul className="rounded-xl bg-accent-light p-3 text-sm text-warning">
            {result.skipped.slice(0, 10).map((s, i) => <li key={i}>Row {s.row} · {fmtDay(s.date)}</li>)}
            {result.skipped.length > 10 && <li>…and {result.skipped.length - 10} more</li>}
          </ul>
        )}
        {review && pdf && <Button variant="outline" className="w-full" onClick={() => void printApproved()}><FilePdf size={18} />Comparison PDF</Button>}
        <Button className="w-full" onClick={onClose}>Done</Button>
        {report}
      </Card>
    )
  }

  // ------------------------------------------------ preview ------------------------------------------------
  return (
    <div className="space-y-4">
      <span className="inline-flex rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">{KIND_LABEL[kind]}{aiRead ? ' · read by AI' : review ? ' · reviewed' : ''}</span>
      {aiRead && (
        <div className="flex items-start gap-2 rounded-xl bg-accent-light p-3 text-sm text-warning">
          <Robot size={22} className="mt-0.5 shrink-0" />
          <div><div className="font-semibold">Read by AI. Please check every row.</div>
            <div>Nothing has been saved. Rows the AI wasn’t sure about are marked.</div>
            {notes.length > 0 && <ul className="mt-1 list-disc pl-5">{notes.map((n) => <li key={n}>{n}</li>)}</ul>}</div>
        </div>
      )}

      <div className="space-y-3">
        {rows.map((r, i) => {
          const a = dirty ? null : analysis?.[i]
          const errs = a?.errors ?? []
          const bad = errs.length > 0
          const hints = r.problems.filter((p) => !errs.includes(p))
          return (
            <Card key={r.key} className={cx('space-y-3 p-3', bad ? 'border-danger' : (r.confidence === 'low' || r.problems.length > 0) && 'border-warning')}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink-soft">Class {i + 1}</span>
                <button aria-label={`Remove class ${i + 1}`} onClick={() => { setRows((x) => x.filter((y) => y.key !== r.key)); setDirty(true) }} className="press grid h-9 w-9 place-items-center rounded-full text-ink-soft hover:bg-surface-muted"><Trash size={18} /></button>
              </div>
              <input aria-label={`Class ${i + 1} subject`} placeholder="Subject, for example Computer Science 101" maxLength={120} value={r.subject} onChange={(e) => edit(r.key, { subject: e.target.value })} className={inputCls} />
              <div className="grid grid-cols-2 gap-2">
                <select aria-label={`Class ${i + 1} day`} value={r.day ?? ''} onChange={(e) => edit(r.key, { day: e.target.value === '' ? null : Number(e.target.value) })} className={inputCls}>
                  <option value="">Day…</option>{DAYS.map((d, n) => <option key={d} value={n}>{d}</option>)}
                </select>
                <input aria-label={`Class ${i + 1} section`} placeholder="Section" maxLength={20} value={r.section} onChange={(e) => edit(r.key, { section: e.target.value })} className={inputCls} />
                <input aria-label={`Class ${i + 1} start time`} type="time" value={r.start} onChange={(e) => edit(r.key, { start: e.target.value })} className={inputCls} />
                <input aria-label={`Class ${i + 1} end time`} type="time" value={r.end} onChange={(e) => edit(r.key, { end: e.target.value })} className={inputCls} />
              </div>
              <select aria-label={`Class ${i + 1} room`} value={r.room_id ?? ''} onChange={(e) => edit(r.key, { room_id: e.target.value || null, problems: r.problems.filter((p) => !/[Rr]oom/.test(p)) })} className={inputCls}>
                <option value="">{r.room_text ? `Choose a room (“${r.room_text}”)` : 'Choose a room…'}</option>
                {roomsQ.data?.filter((x) => x.active).map((x) => <option key={x.id} value={x.id}>{roomLabel(x.id)}</option>)}
              </select>
              <div className="rounded-xl bg-surface-muted p-3 text-sm">
                <div className="font-semibold">Faculty synchronization</div>
                <div className="mt-1 text-ink-soft">Schedule name: {r.instructor || 'No instructor name detected'}</div>
                <div className="mt-1">
                  {linkedRows[i].faculty_id
                    ? <span>Matched to {facultyQ.data?.find((p) => p.id === linkedRows[i].faculty_id)?.full_name ?? 'Faculty account'} · review before confirming</span>
                    : linkedRows[i].faculty_match === 'ambiguous' ? 'More than one account matches; this class will remain unassigned.'
                      : linkedRows[i].faculty_match === 'unmatched' ? 'No exact account match; this class will remain unassigned.'
                        : linkedRows[i].faculty_match === 'missing' ? 'No instructor name was detected; this class will remain unassigned.'
                          : linkedRows[i].faculty_match === 'matched' ? 'Head of Department chose to leave this class unassigned.'
                          : 'No Faculty account match; this class will remain unassigned.'}
                </div>
                {linkedRows[i].faculty_id && <button type="button" className="mt-2 font-semibold text-primary" onClick={() => edit(r.key, { faculty_id: null, faculty_match: 'matched' })}>Keep this class unassigned</button>}
              </div>
              {errs.map((e) => <p key={e} role="alert" className="flex items-start gap-1.5 text-sm text-danger"><WarningCircle size={18} className="mt-0.5 shrink-0" />{e}</p>)}
              {!a && hints.map((h) => <p key={h} className="flex items-start gap-1.5 text-sm text-warning"><WarningCircle size={18} className="mt-0.5 shrink-0" />{h}</p>)}
              {a && !bad && (
                <div className="flex flex-wrap gap-1.5 text-xs">
                  <span className="rounded-full bg-success/10 px-2 py-0.5 font-semibold text-success">{a.occurrences} date{a.occurrences === 1 ? '' : 's'}</span>
                  {a.needs_approval && <span className="rounded-full bg-accent-light px-2 py-0.5 font-semibold text-warning">Needs approval</span>}
                  {a.calendar_skipped > 0 && <span className="rounded-full bg-surface-muted px-2 py-0.5 text-ink-soft">{a.calendar_skipped} skipped (exam weeks)</span>}
                  {a.displaces > 0 && <span className="rounded-full bg-accent-light px-2 py-0.5 text-warning">replaces {a.displaces} ad hoc booking{a.displaces === 1 ? '' : 's'}</span>}
                  {a.conflicts > 0 && <span className="rounded-full bg-danger/10 px-2 py-0.5 text-danger">{a.conflicts} date{a.conflicts === 1 ? '' : 's'} already taken, will be skipped</span>}
                </div>
              )}
            </Card>
          )
        })}
      </div>

      {analysis && !dirty && (
        <Card className="p-4 text-sm">
          {errorsAnywhere
            ? <p className="font-semibold text-danger">Fix the highlighted classes, then check again.</p>
            : <p><span className="font-semibold">Ready.</span> {totals.occ} reservations{totals.appr ? `, ${totals.appr} class${totals.appr === 1 ? '' : 'es'} needing approval` : ''}{totals.disp ? `, ${totals.disp} ad hoc booking${totals.disp === 1 ? '' : 's'} will be replaced` : ''}{totals.conf ? `, ${totals.conf} date${totals.conf === 1 ? '' : 's'} already taken` : ''}.</p>}
        </Card>
      )}
      {dirty && analysis && <p className="text-sm text-ink-soft">You changed something. Check the schedule again before confirming.</p>}

      <FormError error={stage.error ?? confirm.error ?? saveReview.error ?? facultyQ.error} />
      {facultyQ.isLoading && <p role="status" className="text-sm text-ink-soft">Loading Faculty accounts…</p>}
      {review && importId && !dirty && !saveReview.isSuccess && (
        <p role="status" className="flex items-center gap-2 text-sm text-ink-soft">
          {saveReview.isError ? <>Saving your review failed. <button onClick={saveAgain} className="font-semibold text-primary">Try again</button></> : 'Saving your review…'}
        </p>
      )}
      <div className="space-y-2">
        <Button variant={canConfirm ? 'outline' : 'solid'} className="w-full" disabled={stage.isPending || !rows.length || !sem || facultyQ.isLoading || facultyQ.isError || linkedRows.some((r) => r.faculty_match === undefined)} onClick={check}>{stage.isPending ? 'Checking…' : 'Check schedule'}</Button>
        <Button className="w-full" disabled={!canConfirm || confirm.isPending} onClick={finish}>{confirm.isPending ? 'Creating reservations…' : 'Confirm and create reservations'}</Button>
        <Button variant="ghost" className="w-full" onClick={startOver}>Start over</Button>
      </div>
    </div>
  )
}
