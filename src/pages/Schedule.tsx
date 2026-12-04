import { useEffect, useMemo, useState } from 'react'
import { CalendarDots, CaretLeft, CaretRight, PencilSimple, Printer, Trash, UploadSimple } from '@phosphor-icons/react'
import { useAuth } from '../lib/auth'
import { useView } from '../lib/view'
import { useCalendar, useScheduleClasses, type ScheduleClassRow } from '../hooks/useStaffData'
import { ScheduleImport } from '../components/ScheduleImport'
import { useCancelImport, useDepartmentScheduleImports, useHeldImports, type HeldImport } from '../hooks/useSchedule'
import { useQueryClient } from '@tanstack/react-query'
import { SavedAnswers } from '../components/SavedAnswers'
import { Button, Card, EmptyState, ErrorState, SectionTitle, Skeleton } from '../components/ui'
import { fmtDate, fmtTime, parseRange } from '../lib/format'
import { PrintSheet } from '../components/PrintSheet'
import type { PrintRow } from '../lib/printRows'
import { groupSectionSchedules } from '../lib/sectionSchedule'
import { SectionSchedulePrint } from '../components/SectionSchedulePrint'
import { useRoomList } from '../hooks/useStaffData'

const TZ = 'Asia/Manila'
type Mode = 'day' | 'week'
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date())
const addDays = (day: string, amount: number) => {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + amount)
  return date.toISOString().slice(0, 10)
}
const mondayOf = (day: string) => {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay()
  return addDays(day, -((weekday + 6) % 7))
}
const dayInManila = (instant: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(instant)
const startOf = (day: string) => new Date(`${day}T00:00:00+08:00`)

function ClassCard({ row }: { row: ScheduleClassRow }) {
  const time = parseRange(row.time_range)
  return <article className="schedule-class-card">
    <time dateTime={time.start.toISOString()} className="schedule-class-time">{fmtTime(time.start)} – {fmtTime(time.end)}</time>
    <strong>{row.title}</strong>
    <span>{row.rooms ? `${row.rooms.code} · ${row.rooms.name}` : 'No room needed'}</span>
  </article>
}

export default function Schedule() {
  const { profile } = useAuth()
  const { view } = useView()
  const isHead = view === 'dept_head'
  const calendar = useCalendar(true)
  const terms = calendar.data?.filter(item => item.kind === 'semester') ?? []
  const currentDay = today()
  const currentTerm = terms.find(item => item.start_date <= currentDay && item.end_date >= currentDay)
  const [termId, setTermId] = useState('')
  const selectedTerm = terms.find(item => item.id === termId) ?? (termId === '' ? currentTerm : undefined)
  const [mode, setMode] = useState<Mode>('week')
  const [anchor, setAnchor] = useState(currentDay)
  const [importing, setImporting] = useState(false)
  const [draft, setDraft] = useState<HeldImport | undefined>()
  const qc = useQueryClient()
  const [printing, setPrinting] = useState(false)
  const weekStart = mondayOf(anchor)
  const visibleFrom = mode === 'week' ? weekStart : anchor
  const visibleTo = mode === 'week' ? addDays(weekStart, 6) : anchor
  const queryFrom = selectedTerm?.start_date ?? visibleFrom
  const queryTo = selectedTerm?.end_date ?? visibleTo
  const query = useScheduleClasses(queryFrom, queryTo, null, isHead ? null : profile?.id ?? null, !isHead && !!profile?.id)
  const sectionImports = useDepartmentScheduleImports(selectedTerm?.id, isHead && !!profile?.department_id)
  const roomList = useRoomList()
  const sectionSchedules = useMemo(() => groupSectionSchedules(sectionImports.data ?? []), [sectionImports.data])
  const savedAnswersEnabled = isHead && !!profile?.department_id
  const held = useHeldImports(isHead && !!profile?.department_id)
  const discard = useCancelImport()
  const closeImport = () => { setImporting(false); setDraft(undefined); void query.refetch(); void sectionImports.refetch(); void qc.invalidateQueries({ queryKey: ['held-imports'] }) }

  useEffect(() => {
    if (!selectedTerm) return
    setAnchor(currentDay >= selectedTerm.start_date && currentDay <= selectedTerm.end_date ? currentDay : selectedTerm.start_date)
  }, [selectedTerm?.id])

  const visibleRows = useMemo(() => (query.data ?? []).filter(row => {
    const start = parseRange(row.time_range).start
    const day = dayInManila(start)
    return day >= visibleFrom && day <= visibleTo
  }), [query.data, visibleFrom, visibleTo])
  const byDay = useMemo(() => new Map(visibleRows.reduce((groups, row) => {
    const day = dayInManila(parseRange(row.time_range).start)
    groups.set(day, [...(groups.get(day) ?? []), row])
    return groups
  }, new Map<string, ScheduleClassRow[]>())), [visibleRows])
  const days = mode === 'day' ? [anchor] : Array.from({ length: 7 }, (_, index) => addDays(weekStart, index))
  const printedRows: PrintRow[] = useMemo(() => [...(query.data ?? [])]
    .sort((a, b) => parseRange(a.time_range).start.getTime() - parseRange(b.time_range).start.getTime())
    .map(row => {
      const time = parseRange(row.time_range)
      return { kind: 'row', cells: [fmtDate(time.start), `${fmtTime(time.start)} – ${fmtTime(time.end)}`, row.title, row.rooms ? `${row.rooms.code} · ${row.rooms.name}` : 'No room needed'] }
    }), [query.data])

  const move = (direction: number) => {
    const amount = mode === 'day' ? 1 : 7
    let next = addDays(anchor, amount * direction)
    if (selectedTerm) {
      if (next < selectedTerm.start_date) next = selectedTerm.start_date
      if (next > selectedTerm.end_date) next = selectedTerm.end_date
    }
    setAnchor(next)
  }
  const goToday = () => setAnchor(selectedTerm && (currentDay < selectedTerm.start_date || currentDay > selectedTerm.end_date) ? selectedTerm.start_date : currentDay)
  const periodLabel = mode === 'day'
    ? fmtDate(startOf(anchor))
    : `${fmtDate(startOf(weekStart))} – ${fmtDate(startOf(visibleTo))}`
  const print = () => {
    setPrinting(true)
    requestAnimationFrame(() => requestAnimationFrame(() => { window.print(); setPrinting(false) }))
  }

  return (
    <div className="workspace-page staff-workspace schedule-workspace space-y-3">
      <SectionTitle action={isHead && !importing && !!profile?.department_id && <Button className="min-h-10 px-3 text-sm" onClick={() => setImporting(true)}><UploadSimple size={18} weight="bold" /> Import schedule</Button>}>
        {isHead ? 'Class schedule' : 'Schedule'}
      </SectionTitle>
      {savedAnswersEnabled && !importing && <SavedAnswers />}
      {!importing && !!held.data?.length && (
        <Card className="divide-y divide-line">
          {held.data.map(item => <div key={item.id} className="flex items-center gap-2 px-4 py-3">
            <span className="min-w-0 flex-1 font-semibold">{item.parsed.length} class{item.parsed.length === 1 ? '' : 'es'} to fix</span>
            <Button variant="outline" className="min-h-10 px-3 text-sm" onClick={() => { setDraft(item); setImporting(true) }}><PencilSimple size={18} />Fix</Button>
            <button type="button" aria-label="Discard these classes" disabled={discard.isPending} onClick={() => discard.mutate(item.id, { onSuccess: () => void qc.invalidateQueries({ queryKey: ['held-imports'] }) })}
              className="press grid h-10 w-10 place-items-center rounded-full text-ink-soft hover:bg-surface-muted"><Trash size={18} /></button>
          </div>)}
        </Card>
      )}
      {importing ? <ScheduleImport key={draft?.id ?? 'new'} draft={draft} onClose={closeImport} /> : !profile?.department_id && isHead ? (
        <Card><EmptyState icon={<CalendarDots size={24} />} title="No department assigned" hint="Ask your Super Administrator to assign one." /></Card>
      ) : <>
        <div className="schedule-toolbar">
          <label><span>Academic term</span><select value={selectedTerm?.id ?? 'all'} onChange={event => {
            const id = event.target.value
            setTermId(id === 'all' ? 'all' : id)
            const picked = terms.find(item => item.id === id)
            setAnchor(picked ? (currentDay >= picked.start_date && currentDay <= picked.end_date ? currentDay : picked.start_date) : currentDay)
          }}>
            <option value="all">All terms</option>{terms.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select></label>
          {!isHead && <div className="schedule-mode" role="group" aria-label="Schedule view">
            <button type="button" aria-pressed={mode === 'day'} onClick={() => setMode('day')}>Day</button>
            <button type="button" aria-pressed={mode === 'week'} onClick={() => setMode('week')}>Week</button>
          </div>}
          {!isHead && <div className="schedule-period" aria-label={periodLabel}>
            <button type="button" aria-label="Previous period" onClick={() => move(-1)}><CaretLeft size={18} /></button>
            <button type="button" className="schedule-today" onClick={goToday}>Today</button>
            <button type="button" aria-label="Next period" onClick={() => move(1)}><CaretRight size={18} /></button>
            <strong>{periodLabel}</strong>
          </div>}
          {isHead
            ? <Button variant="outline" disabled={!selectedTerm || sectionImports.isLoading || sectionImports.isError || !sectionSchedules.length} onClick={() => { setPrinting(true); requestAnimationFrame(() => requestAnimationFrame(() => { window.print(); setPrinting(false) })) }}><Printer size={18} />Print / Save all sections PDF</Button>
            : <Button variant="outline" disabled={!selectedTerm || query.isLoading || query.isError || !printedRows.length} onClick={print}><Printer size={18} />Print / Save PDF</Button>}
        </div>
        {selectedTerm && <p className="schedule-term-note">{isHead ? `The PDF uses confirmed section data for ${selectedTerm.label}.` : `The timetable and PDF use ${selectedTerm.label}'s calendar date range.`}</p>}
        {isHead ? sectionImports.isLoading ? <Skeleton className="h-16" />
          : sectionImports.isError ? <ErrorState message={(sectionImports.error as Error).message} onRetry={() => sectionImports.refetch()} />
          : !selectedTerm ? <Card><EmptyState icon={<CalendarDots size={24} />} title="Choose an academic term" hint="Select one term to view and print its confirmed program sections." /></Card>
          : sectionSchedules.length ? <SectionSchedulePrint sections={sectionSchedules} term={selectedTerm.label} rooms={roomList.data ?? []} />
          : <Card><EmptyState icon={<CalendarDots size={24} />} title="No confirmed section schedules" hint="Confirm a schedule import for this term to build its section PDF." action={profile?.department_id ? <Button className="mt-1 min-h-10" onClick={() => setImporting(true)}>Import schedule</Button> : undefined} /></Card>
          : query.isLoading ? <div className="space-y-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-16" />)}</div>
          : query.isError ? <ErrorState message={(query.error as Error).message} onRetry={() => query.refetch()} />
          : visibleRows.length ? <div className={`schedule-calendar schedule-calendar--${mode}`}>
            {days.map(day => <section className="schedule-day" key={day} aria-label={fmtDate(startOf(day))}>
              <h2>{fmtDate(startOf(day))}</h2>
              {byDay.get(day)?.length ? byDay.get(day)!.map(row => <ClassCard key={row.id} row={row} />) : <p className="schedule-day-empty">No confirmed classes</p>}
            </section>)}
          </div> : <Card><EmptyState icon={<CalendarDots size={24} />} title={isHead ? 'No confirmed classes in this period' : 'No assigned classes in this period'} hint={isHead ? 'Import or choose another term to view the department schedule.' : 'Assigned confirmed classes will appear here.'} action={isHead && profile?.department_id ? <Button className="mt-1 min-h-10" onClick={() => setImporting(true)}>Import schedule</Button> : undefined} /></Card>}
      </>}
      {printing && selectedTerm && isHead && <SectionSchedulePrint sections={sectionSchedules} term={selectedTerm.label} rooms={roomList.data ?? []} printing />}
      {printing && selectedTerm && !isHead && <PrintSheet title={`${profile?.full_name ?? 'Faculty'} Schedule`}
        meta={[`${selectedTerm.label} calendar date range`, 'Confirmed classes assigned to this Faculty member']}
        columns={[{ label: 'Day and date' }, { label: 'Time' }, { label: 'Class' }, { label: 'Room' }]}
        rows={printedRows} empty="No confirmed classes in this term." />}
    </div>
  )
}
