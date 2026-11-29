import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { CalendarDots, CaretLeft, CaretRight, PencilSimple, Plus, Trash } from '@phosphor-icons/react'
import { useCalendar, useTermClassCounts, useWrite } from '../hooks/useStaffData'
import { Button, Skeleton } from '../components/ui'
import { Field, FormError, inputCls } from '../components/form'
import { ActionsMenu } from '../components/ActionsMenu'
import { Dialog } from '../components/Dialog'
import { InlineError, Pill } from '../components/dash'
import { LEVELS, currentYear, daysBetween, termsFor, yearLabel, type Level, type Term, type TermState } from '../lib/academic'

/** Registrar: academic year per level (migration 0013). The active term follows today's date. */

const TZ = 'Asia/Manila'
const todayKey = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date())
const fmt = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const STATE: Record<TermState, { label: string; tone: 'info' | 'success' | 'neutral' } | null> = {
  active: { label: 'Active', tone: 'success' }, next: { label: 'Next', tone: 'info' }, upcoming: { label: 'Upcoming', tone: 'neutral' }, ended: { label: 'Ended', tone: 'neutral' },
}
const levelLabel = (l: Level) => LEVELS.find(x => x.v === l)!.label

type Draft = { id?: string; kind: 'semester'; level: Level | null; label: string; start: string; end: string }

function EntryDialog({ draft, onClose }: { draft: Draft; onClose: () => void }) {
  const w = useWrite('academic_calendar', ['calendar'])
  const [d, setD] = useState(draft)
  const bad = !!d.start && !!d.end && d.end < d.start
  const m = d.id ? w.update : w.insert
  const save = (e: FormEvent) => {
    e.preventDefault(); if (bad || !d.label.trim()) return
    const row = { kind: d.kind, level: d.level, label: d.label.trim(), start_date: d.start, end_date: d.end }
    if (d.id) w.update.mutate({ id: d.id, patch: row }, { onSuccess: onClose })
    else w.insert.mutate(row, { onSuccess: onClose })
  }
  const title = `${d.id ? 'Edit' : 'Add'} ${levelLabel(d.level!)} term`
  return <Dialog title={title} onClose={onClose}>
    <form onSubmit={save} className="space-y-3">
      <Field label="Name"><input required maxLength={80} value={d.label} onChange={e => setD({ ...d, label: e.target.value })} className={inputCls} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Starts"><input required type="date" value={d.start} onChange={e => setD({ ...d, start: e.target.value })} className={inputCls} /></Field>
        <Field label="Ends"><input required type="date" value={d.end} min={d.start} onChange={e => setD({ ...d, end: e.target.value })} className={inputCls} /></Field>
      </div>
      {bad && <p role="alert" className="text-sm text-danger">The end date can’t be before the start date.</p>}
      <FormError error={m.error} />
      <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" disabled={m.isPending || bad || !d.label.trim()}>Save</Button></div>
    </form>
  </Dialog>
}

export default function Calendar() {
  const q = useCalendar()
  const counts = useTermClassCounts()
  const w = useWrite('academic_calendar', ['calendar'])
  const [today, setToday] = useState(todayKey)
  // Re-check the date every minute, so Active switches on its own at midnight.
  useEffect(() => { const t = setInterval(() => setToday(todayKey()), 60_000); return () => clearInterval(t) }, [])
  const entries = useMemo(() => q.data ?? [], [q.data])
  const [year, setYear] = useState(() => currentYear(today))
  const [level, setLevel] = useState<Level>('college')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [deleting, setDeleting] = useState<{ id: string; label: string; kind: 'term' } | null>(null)
  const lv = LEVELS.find(l => l.v === level)!
  const terms = termsFor(entries, year, today, level)
  const active = terms.find(term => term.state === 'active')
  const next = terms.find(term => term.start_date > today)
  const missing = lv.terms.filter(name => !terms.some(term => term.label.toLowerCase() === name.toLowerCase()))
  const isCurrent = year === currentYear(today)
  const progress = active ? Math.max(0, Math.min(100, Math.round(
    100 * daysBetween(active.start_date, today) / Math.max(1, daysBetween(active.start_date, active.end_date))
  ))) : 0
  const remaining = active ? daysBetween(today, active.end_date) : 0
  const newTerm = (label = '') => setDraft({ kind: 'semester', level, label, start: '', end: '' })
  const edit = (entry: Term) => setDraft({
    id: entry.id, kind: 'semester', level: entry.level ?? 'college',
    label: entry.label, start: entry.start_date, end: entry.end_date,
  })

  return <div className="ay">
    <header className="ay-head">
      <div><h1>Academic calendar</h1><p>Terms by academic level.</p></div>
      <div className="ay-head-actions">
        {isCurrent ? <span className="ay-current-year">Current academic year</span> : <button type="button" className="dh-link" onClick={() => setYear(currentYear(today))}>Go to current year</button>}
        <div className="ay-years" role="group" aria-label="Academic year">
          <button type="button" aria-label="Previous year" onClick={() => setYear(year - 1)}><CaretLeft size={17} /></button>
          <span aria-live="polite">{yearLabel(year)}</span>
          <button type="button" aria-label="Next year" onClick={() => setYear(year + 1)}><CaretRight size={17} /></button>
        </div>
      </div>
    </header>

    {q.isLoading ? <div role="status" aria-label="Loading academic calendar"><Skeleton className="h-12" /><Skeleton className="mt-5 h-48" /></div>
      : q.isError ? <InlineError message={(q.error as Error).message} onRetry={() => q.refetch()} />
      : <>
        <div className="ay-tabs" role="tablist" aria-label="Academic level">
          {LEVELS.map((item, index) => <button key={item.v} id={`ay-tab-${item.v}`} type="button" role="tab"
            aria-selected={level === item.v} aria-controls="ay-level-panel" tabIndex={level === item.v ? 0 : -1}
            onClick={() => setLevel(item.v)} onKeyDown={event => {
              const keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End']
              if (!keys.includes(event.key)) return
              event.preventDefault()
              const target = event.key === 'Home' ? 0 : event.key === 'End' ? LEVELS.length - 1
                : (index + (event.key === 'ArrowRight' ? 1 : -1) + LEVELS.length) % LEVELS.length
              setLevel(LEVELS[target].v)
              document.getElementById(`ay-tab-${LEVELS[target].v}`)?.focus()
            }}>{item.label}</button>)}
        </div>

        <div id="ay-level-panel" role="tabpanel" aria-labelledby={`ay-tab-${level}`} className="ay-level-panel">
          {active ? <section className="ay-active" aria-labelledby="ay-active-title">
            <div className="ay-active-heading">
              <div><span className="ay-active-label">Active term</span><h2 id="ay-active-title">{active.label}</h2><p>{fmt(active.start_date)} – {fmt(active.end_date)}</p></div>
              <button type="button" className="ay-btn" onClick={() => edit(active)}><PencilSimple size={16} />Edit dates</button>
            </div>
            <div className="ay-progress-label"><span>{remaining === 0 ? 'Ends today' : `${remaining} ${remaining === 1 ? 'day' : 'days'} remaining`}</span><span>{progress}% elapsed</span></div>
            <div className="ay-progress" role="progressbar" aria-label="Active term progress" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${progress}%` }} /></div>
            <p className="ay-auto-note">Term status updates automatically from these dates.</p>
          </section> : <section className="ay-no-active" aria-label="Current term status">
            <CalendarDots size={20} aria-hidden="true" /><div><h2>No active term{!isCurrent && ` in ${yearLabel(year)}`}</h2>
              <p>{next ? `${next.label} starts ${fmt(next.start_date)}.` : `Set term dates for ${lv.label}.`}</p></div>
          </section>}

          <section className="ay-term-section" aria-labelledby="ay-terms-title">
            <div className="ay-section-head"><div><h2 id="ay-terms-title">{lv.label} terms</h2><span>{terms.length} {terms.length === 1 ? 'term' : 'terms'} configured</span></div>
              <button type="button" className="ay-btn" onClick={() => newTerm()}><Plus size={16} />Add term</button>
            </div>
            <table className="ay-term-table">
              <caption className="sr-only">{lv.label} terms for {yearLabel(year)}</caption>
              <thead><tr><th scope="col">Term</th><th scope="col">Dates</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {terms.map(term => {
                  const state = STATE[term.state]
                  const classes = counts.data?.get(term.id)
                  return <tr key={term.id}>
                    <th scope="row"><span>{term.label}</span>{classes != null && classes > 0 && <small>{classes} scheduled {classes === 1 ? 'class' : 'classes'}</small>}</th>
                    <td className="ay-term-dates">{fmt(term.start_date)} – {fmt(term.end_date)}</td>
                    <td className="ay-term-status">{state && <Pill tone={state.tone}>{state.label}</Pill>}</td>
                    <td><div className="ay-row-actions"><button type="button" className="ay-edit" aria-label={`Edit dates for ${term.label}`} onClick={() => edit(term)}>Edit dates</button>
                      <ActionsMenu compact accessibleLabel={`Actions for ${term.label}`}><button type="button" className="ay-delete-option" onClick={() => { w.remove.reset(); setDeleting({ id: term.id, label: term.label, kind: 'term' }) }}><Trash size={15} />Delete term</button></ActionsMenu>
                    </div></td>
                  </tr>
                })}
                {missing.map(name => <tr key={name} className="ay-unconfigured">
                  <th scope="row">{name}</th><td className="ay-term-dates">Dates needed</td><td className="ay-term-status"><span className="ay-setup-status">Unconfigured</span></td>
                  <td><button type="button" className="ay-edit" aria-label={`Set dates for ${name}`} onClick={() => newTerm(name)}>Set dates</button></td>
                </tr>)}
              </tbody>
            </table>
          </section>
        </div>

      </>}

    {draft && <EntryDialog draft={draft} onClose={() => setDraft(null)} />}
    {deleting && <Dialog title={`Delete ${deleting.kind}`} onClose={() => { if (!w.remove.isPending) setDeleting(null) }}>
      <p className="text-sm">Delete “{deleting.label}” from the academic calendar?</p>
      <FormError error={w.remove.error} />
      <div className="mt-5 flex justify-end gap-2"><Button variant="ghost" disabled={w.remove.isPending} onClick={() => setDeleting(null)}>Cancel</Button>
        <Button variant="danger" disabled={w.remove.isPending} onClick={() => w.remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}>{w.remove.isPending ? 'Deleting…' : `Delete ${deleting.kind}`}</Button></div>
    </Dialog>}
  </div>
}
