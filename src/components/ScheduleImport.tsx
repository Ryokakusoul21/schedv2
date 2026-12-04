import { LEVELS } from '../lib/academic'
import { useMemo, useState, type ReactNode } from 'react'
import { CheckCircle, FilePdf, Robot } from '@phosphor-icons/react'
import { useAuth } from '../lib/auth'
import { FunctionError } from '../lib/functions'
import { useCalendar, useRoomList, useScheduleFaculty } from '../hooks/useStaffData'
import { useCancelImport, useConfirmImport, useParseScheduleFile, useSaveReview, useStageImport, type HeldImport, type ImportResult, type RowAnalysis } from '../hooks/useSchedule'
import type { PreviewRow } from '../../supabase/functions/_shared/schedule.ts'
import { ImportClassList } from './ImportClassList'
import { ImportReview, type ReviewResult } from './ImportReview'
import { looksScanned, readSchedulePdf, renderPageImages } from '../lib/pdfRead'
import { cellMarks, diffImport } from '../lib/importDiff'
import { layoutSheet } from '../lib/importLayout'
import { buildReport } from '../lib/importReport'
import { ImportReportPrint } from './ImportReportPrint'
import type { ExtractedPage } from '../lib/pdfGrid'
import { Button, Card } from './ui'
import { FileDrop } from './FileDrop'
import { detectFile, KIND_LABEL } from '../lib/fileKind'
import { FormError, inputCls } from './form'
import { fmtDay } from '../lib/format'
import { matchFaculty, needsNoRoom } from '../lib/importMatch'

// Schedules come only from a PDF or a photo (Excel, CSV and manual entry removed 2026-11-27).
type Kind = 'pdf' | 'photo'
type Row = PreviewRow & { key: string }
type SectionDetails = Pick<PreviewRow, 'program' | 'year' | 'adviser' | 'student_count'>
const sectionKey = (row: PreviewRow) => `${row.program?.trim() ?? ''}\u0000${row.year?.trim() ?? ''}\u0000${row.section.trim()}`
const detailsFromRows = (items: PreviewRow[]) => Object.fromEntries([...new Map(items.filter(r => r.section.trim()).map(row => [sectionKey(row), row])).entries()].map(([key, row]) => {
  return [key, { program: row.program ?? '', year: row.year ?? '', adviser: row.adviser ?? '', student_count: row.student_count ?? null }]
})) as Record<string, SectionDetails>
// A class with no room printed and a subject such as thesis or on-the-job training needs no room.
const keyed = (rows: PreviewRow[]): Row[] => rows.map((r) => ({ ...r, no_room: r.no_room ?? (!r.room_id && needsNoRoom(r.subject)), key: crypto.randomUUID() }))
// A held-back draft keeps only what the database stored, so the rest is filled in.
const fromDraft = (rows: PreviewRow[]): Row[] => keyed(rows.map((r) => ({ ...r, room_text: '', instructor: null, confidence: 'high', problems: [], faculty_match: 'matched' })))

export function ScheduleImport({ onClose, draft }: { onClose: () => void; draft?: HeldImport }) {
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

  const [step, setStep] = useState<'choose' | 'review' | 'preview' | 'done'>(draft ? 'preview' : 'choose')
  const [semester, setSemester] = useState(draft?.semester_id ?? '')
  const sem = semester || defaultSem?.id || ''
  const [kind, setKind] = useState<Kind>('pdf')
  const [pdf, setPdf] = useState<{ file: File; pages: ExtractedPage[] } | null>(null)
  const [review, setReview] = useState<ReviewResult | null>(null)
  const [reading, setReading] = useState(false)
  const [report, setReport] = useState<ReactNode>(null)
  const [rows, setRows] = useState<Row[]>(() => (draft ? fromDraft(draft.parsed) : []))
  const [sectionDetails, setSectionDetails] = useState<Record<string, SectionDetails>>(() => detailsFromRows(draft?.parsed ?? []))
  const [notes, setNotes] = useState<string[]>([])
  const [aiRead, setAiRead] = useState(false)
  const [importId, setImportId] = useState<string | null>(draft?.id ?? null)
  const [analysis, setAnalysis] = useState<RowAnalysis[] | null>(null)
  const [dirty, setDirty] = useState(true)
  const [readError, setReadError] = useState<string | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)

  const linkedRows = useMemo(() => rows.map((r) => {
    const details = sectionDetails[sectionKey(r)] ?? {}
    const withDetails = { ...r, ...details }
    if (r.faculty_id !== undefined) return withDetails
    const match = matchFaculty(r.instructor, facultyQ.data ?? [])
    return { ...withDetails, faculty_id: match.facultyId, faculty_match: match.status }
  }), [rows, facultyQ.data, sectionDetails])

  const sectionRows = useMemo(() => [...new Map(rows.filter(r => r.section.trim()).map(row => [sectionKey(row), row])).entries()].sort((a, b) => a[1].section.localeCompare(b[1].section)), [rows])

  const roomLabel = (id: string) => { const r = roomsQ.data?.find((x) => x.id === id); return r ? `${r.name}${r.owner_department_id && r.owner_department_id !== profile?.department_id ? ' — needs approval' : ''}` : '' }

  const begin = (k: Kind, parsed: PreviewRow[], n: string[] = [], ai = false) => {
    setKind(k); setRows(keyed(parsed)); setNotes(n); setAiRead(ai)
    setSectionDetails(detailsFromRows(parsed))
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
  const editSection = (key: string, patch: Partial<SectionDetails>) => {
    setSectionDetails(current => ({ ...current, [key]: { ...(current[key] ?? {}), ...patch } }))
    setDirty(true)
  }

  const check = () => stage.mutate({ importId, kind, semester: sem, rows: linkedRows }, { onSuccess: (s) => {
    setImportId(s.id); setAnalysis(s.analysis); setDirty(false)
    // The review (what was read, every flag and the head's answers) is stored once, with the first staged import.
    if (review && !importId) saveReview.mutate({ importId: s.id, extracted: review.extracted, fileName: pdf?.file.name ?? 'schedule.pdf', issues: review.issues, answers: review.answers, rules: review.rules })
  } })
  // Classes with errors are held back as a draft; the rest are reserved. Only an all-error import cannot be confirmed.
  const okCount = analysis?.filter((a) => a.errors.length === 0).length ?? 0
  const badCount = (analysis?.length ?? 0) - okCount
  // A reviewed PDF can be confirmed only once its review (questions and answers) is stored; the database checks the answers too.
  const reviewSaved = !review || saveReview.isSuccess
  const canConfirm = !!importId && !dirty && okCount > 0 && rows.length > 0 && reviewSaved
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
          {result.no_room > 0 && <li>{result.no_room} timetable date{result.no_room === 1 ? '' : 's'} saved for classes that need no room.</li>}
          {result.held > 0 && <li className="font-semibold text-warning">{result.held} class{result.held === 1 ? '' : 'es'} held back to fix later. Open them from Schedule.</li>}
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

      <ImportClassList rows={rows} linked={linkedRows} analysis={rows.map((_, i) => (dirty ? null : analysis?.[i]))} rooms={roomsQ.data ?? []} roomLabel={roomLabel}
        facultyName={(id) => facultyQ.data?.find((p) => p.id === id)?.full_name} onEdit={edit}
        onRemove={(key) => { setRows((x) => x.filter((y) => y.key !== key)); setDirty(true) }} />

      {sectionRows.length > 0 && <Card className="space-y-3 p-4">
        <h3 className="font-semibold">Review section details from PDF</h3>
        {sectionRows.map(([key, row]) => {
          const details = sectionDetails[key] ?? {}
          return <fieldset key={key} className="space-y-2 border-t border-line pt-3">
            <legend className="px-1 text-sm font-semibold">{details.program || row.program || 'Program not provided'} · {row.section}{(details.year || row.year) ? ` · ${details.year || row.year}` : ''}</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <input aria-label={`${row.section} program`} placeholder="Program" maxLength={120} value={details.program ?? ''} onChange={e => editSection(key, { program: e.target.value })} className={inputCls} />
              <input aria-label={`${row.section} year`} placeholder="Year level" maxLength={40} value={details.year ?? ''} onChange={e => editSection(key, { year: e.target.value })} className={inputCls} />
              <input aria-label={`${row.section} adviser`} placeholder="Adviser" maxLength={120} value={details.adviser ?? ''} onChange={e => editSection(key, { adviser: e.target.value })} className={inputCls} />
              <input aria-label={`${row.section} student count`} placeholder="Student count" type="number" min="0" max="999" step="1" value={details.student_count ?? ''} onChange={e => editSection(key, { student_count: e.target.value ? Number(e.target.value) : null })} className={inputCls} />
            </div>
          </fieldset>
        })}
      </Card>}

      {analysis && !dirty && (
        <Card className="p-4 text-sm">
          {okCount === 0
            ? <p className="font-semibold text-danger">Fix the highlighted classes, then check again.</p>
            : <p>{badCount > 0 && <span className="font-semibold text-danger">{badCount} to fix later. </span>}<span className="font-semibold">{okCount} ready.</span> {totals.occ} reservations{totals.appr ? `, ${totals.appr} class${totals.appr === 1 ? '' : 'es'} needing approval` : ''}{totals.disp ? `, ${totals.disp} ad hoc booking${totals.disp === 1 ? '' : 's'} will be replaced` : ''}{totals.conf ? `, ${totals.conf} date${totals.conf === 1 ? '' : 's'} already taken` : ''}.</p>}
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
        <Button className="w-full" disabled={!canConfirm || confirm.isPending} onClick={finish}>{confirm.isPending ? 'Creating reservations…' : badCount > 0 ? `Reserve ${okCount}, fix ${badCount} later` : 'Confirm and create reservations'}</Button>
        {!canConfirm && rows.length > 0 && <p className="text-center text-xs text-ink-soft">{!importId || dirty ? 'Check the schedule first.' : okCount === 0 ? 'Fix at least one class to reserve.' : ''}</p>}
        <Button variant="ghost" className="w-full" onClick={startOver}>Start over</Button>
      </div>
    </div>
  )
}
