import { useMemo, useState } from 'react'
import { CaretDown, CaretRight, MagnifyingGlass, PencilSimple, Trash, WarningCircle } from '@phosphor-icons/react'
import type { PreviewRow } from '../../supabase/functions/_shared/schedule.ts'
import type { RowAnalysis } from '../hooks/useSchedule'
import { cx } from './ui'
import { inputCls } from './form'

export type ListRow = PreviewRow & { key: string }
type Room = { id: string; name: string; active: boolean }
type Filter = 'all' | 'must' | 'optional' | 'unassigned'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const clock = (t: string) => {
  if (!t) return '—'
  const [h, m] = t.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

type Props = {
  rows: ListRow[]
  linked: ListRow[]
  analysis: (RowAnalysis | null | undefined)[]
  rooms: Room[]
  roomLabel: (id: string) => string
  facultyName: (id: string) => string | undefined
  onEdit: (key: string, patch: Partial<PreviewRow>) => void
  onRemove: (key: string) => void
}

export function ImportClassList({ rows, linked, analysis, rooms, roomLabel, facultyName, onEdit, onRemove }: Props) {
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [toggled, setToggled] = useState<Set<string>>(new Set())

  // Must fix blocks reserving: the server's errors after a check, or a missing day, time or room before one.
  // Optional is only advice from reading the file. Unassigned Faculty is informational.
  const info = useMemo(() => rows.map((r, i) => {
    const errs = analysis[i]?.errors ?? []
    const hints = r.problems
    const missing = r.day === null || !r.start || !r.end || (!r.room_id && !r.no_room)
    const must = analysis[i] ? errs.length > 0 : missing
    return { errs, hints, must, optional: !must && (hints.length > 0 || r.confidence === 'low'), unassigned: !linked[i]?.faculty_id }
  }), [rows, linked, analysis])

  const counts = {
    must: info.filter((x) => x.must).length,
    optional: info.filter((x) => x.optional).length,
    unassigned: info.filter((x) => x.unassigned).length,
  }
  const q = query.trim().toLowerCase()
  const shown = rows.map((r, i) => i).filter((i) => {
    const r = rows[i]
    if (filter === 'must' && !info[i].must) return false
    if (filter === 'optional' && !info[i].optional) return false
    if (filter === 'unassigned' && !info[i].unassigned) return false
    return !q || `${r.subject} ${r.section} ${r.instructor ?? ''} ${roomLabel(r.room_id ?? '')}`.toLowerCase().includes(q)
  })

  const groups = useMemo(() => {
    const m = new Map<string, number[]>()
    shown.forEach((i) => { const s = rows[i].section.trim() || 'No section'; m.set(s, [...(m.get(s) ?? []), i]) })
    return [...m.entries()]
  }, [shown, rows])

  const flip = (s: string) => setToggled((t) => { const n = new Set(t); if (n.has(s)) n.delete(s); else n.add(s); return n })
  // Quiet chips are hidden when they say nothing: no optional advice, or no Faculty account matched at all.
  const allUnassigned = rows.length > 0 && counts.unassigned === rows.length
  const chips: [Filter, string, number][] = [['all', 'All', rows.length], ['must', 'Must fix', counts.must],
    ...(counts.optional ? [['optional', 'Optional', counts.optional] as [Filter, string, number]] : []),
    ...(counts.unassigned && !allUnassigned ? [['unassigned', 'Unassigned', counts.unassigned] as [Filter, string, number]] : [])]

  return (
    <div className="space-y-3">
      <div className="sticky top-16 z-20 -mx-1 space-y-2 bg-background/95 px-1 py-2 backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-2">
          {chips.map(([k, label, n]) => (
            <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}
              className={cx('press rounded-full border px-3 py-1.5 text-sm font-semibold', filter === k ? 'border-primary bg-primary text-white' : k === 'must' && n > 0 ? 'border-danger/40 bg-danger/10 text-danger' : 'border-line bg-surface text-ink-soft')}>
              {label} <span className="opacity-80">{n}</span>
            </button>
          ))}
          <label className="relative ml-auto min-w-40 flex-1 sm:max-w-64">
            <MagnifyingGlass size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
            <input aria-label="Search classes" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} className={`${inputCls} min-h-10 pl-9 text-sm`} />
          </label>
        </div>
        {allUnassigned && <p className="text-xs text-ink-soft">No Faculty accounts matched. Classes are reserved without a Faculty link.</p>}
      </div>

      {!groups.length && <p className="rounded-xl bg-surface-muted p-4 text-center text-sm text-ink-soft">No classes match.</p>}

      {groups.map(([section, idx]) => {
        const issues = idx.filter((i) => info[i].must).length
        const filtering = filter !== 'all' || !!q
        const open = filtering || (issues > 0) !== toggled.has(section)
        return (
          <section key={section} className="overflow-hidden rounded-2xl border border-line bg-surface shadow-soft">
            <button type="button" aria-expanded={open} onClick={() => flip(section)} className="flex w-full items-center gap-2 px-4 py-3 text-left">
              {open ? <CaretDown size={16} /> : <CaretRight size={16} />}
              <span className="font-semibold">{section}</span>
              <span className="text-sm text-ink-soft">{idx.length}</span>
              {issues > 0 && <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-danger/10 px-2 py-0.5 text-xs font-semibold text-danger"><WarningCircle size={14} />{issues}</span>}
            </button>
            {open && <ul className="divide-y divide-line border-t border-line">{idx.map((i) => (
              <ClassRow key={rows[i].key} n={i + 1} r={rows[i]} l={linked[i]} a={analysis[i]} x={info[i]} rooms={rooms} roomLabel={roomLabel} facultyName={facultyName}
                editing={editing === rows[i].key} onToggle={() => setEditing(editing === rows[i].key ? null : rows[i].key)}
                onEdit={(p) => onEdit(rows[i].key, p)} onRemove={() => onRemove(rows[i].key)} />
            ))}</ul>}
          </section>
        )
      })}
    </div>
  )
}

type RowProps = {
  n: number; r: ListRow; l: ListRow; a?: RowAnalysis | null
  x: { errs: string[]; hints: string[]; must: boolean; optional: boolean; unassigned: boolean }
  rooms: Room[]; roomLabel: (id: string) => string; facultyName: (id: string) => string | undefined
  editing: boolean; onToggle: () => void; onEdit: (p: Partial<PreviewRow>) => void; onRemove: () => void
}

function ClassRow({ n, r, l, a, x, rooms, roomLabel, facultyName, editing, onToggle, onEdit, onRemove }: RowProps) {
  const bad = x.errs.length > 0
  const room = r.no_room ? '' : r.room_id ? roomLabel(r.room_id).replace(' — needs approval', '') : ''
  const who = l.faculty_id ? facultyName(l.faculty_id) ?? 'Faculty account' : ''
  const msg = l.faculty_match === 'ambiguous' ? 'More than one account matches this name.'
    : l.faculty_match === 'unmatched' ? 'No account matches this name.'
      : l.faculty_match === 'missing' ? 'No instructor name was detected.'
        : l.faculty_match === 'matched' ? 'Left unassigned by you.' : 'No account match.'

  return (
    <li className={cx(x.must && 'bg-danger/5')}>
      <div className="flex items-center gap-2 px-4 py-3">
        <button type="button" aria-expanded={editing} aria-label={`${editing ? 'Close' : 'Edit'} class ${n}`} onClick={onToggle}
          className="grid min-w-0 flex-1 gap-x-4 gap-y-0.5 text-left md:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_minmax(0,1.3fr)_minmax(0,1.4fr)] md:items-center">
          <span className="truncate font-semibold">{r.subject || 'Untitled class'}</span>
          <span className="truncate text-sm text-ink-soft">{r.day === null ? 'No day' : DAYS[r.day]} · {clock(r.start)} – {clock(r.end)}</span>
          <span className={cx('truncate text-sm', room || r.no_room ? 'text-ink-soft' : 'font-semibold text-danger')}>{r.no_room ? 'No room needed' : room || 'No room'}</span>
          <span className={cx('truncate text-sm', who ? 'text-ink-soft' : 'text-ink-soft/70')}>{who || r.instructor || 'Unassigned'}</span>
        </button>
        <span className="flex shrink-0 items-center gap-1.5">
          {x.must && <span className="rounded-full bg-danger/10 px-2 py-0.5 text-xs font-semibold text-danger">Fix</span>}
          {x.optional && <span className="rounded-full bg-surface-muted px-2 py-0.5 text-xs font-semibold text-ink-soft">Review</span>}
          {!bad && a?.needs_approval && <span className="rounded-full bg-accent-light px-2 py-0.5 text-xs font-semibold text-warning">Approval</span>}
          {!bad && !!a?.conflicts && <span className="rounded-full bg-danger/10 px-2 py-0.5 text-xs font-semibold text-danger">{a.conflicts} taken</span>}
          <button type="button" aria-label={`Edit class ${n}`} onClick={onToggle} className="press grid h-9 w-9 place-items-center rounded-full text-ink-soft hover:bg-surface-muted"><PencilSimple size={18} /></button>
          <button type="button" aria-label={`Remove class ${n}`} onClick={onRemove} className="press grid h-9 w-9 place-items-center rounded-full text-ink-soft hover:bg-surface-muted"><Trash size={18} /></button>
        </span>
      </div>

      {bad && (
        <div className="space-y-1 px-4 pb-3">
          {x.errs.map((e) => <p key={e} role="alert" className="flex items-start gap-1.5 text-sm text-danger"><WarningCircle size={18} className="mt-0.5 shrink-0" />{e}</p>)}
        </div>
      )}
      {editing && (
        <div className="space-y-2 border-t border-line bg-surface-muted/50 px-4 py-3">
          {x.hints.map((h) => <p key={h} className="flex items-start gap-1.5 text-sm text-ink-soft"><WarningCircle size={18} className="mt-0.5 shrink-0" />{h}</p>)}
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[2fr_1fr]">
            <input aria-label={`Class ${n} subject`} placeholder="Subject" maxLength={120} value={r.subject} onChange={(e) => onEdit({ subject: e.target.value })} className={inputCls} />
            <input aria-label={`Class ${n} section`} placeholder="Section" maxLength={20} value={r.section} onChange={(e) => onEdit({ section: e.target.value })} className={inputCls} />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <input aria-label={`Class ${n} course code`} placeholder="Course code" maxLength={40} value={r.course_code ?? ''} onChange={(e) => onEdit({ course_code: e.target.value })} className={inputCls} />
            <input aria-label={`Class ${n} units`} placeholder="Units" type="number" min="0" max="99" step="0.5" value={r.units ?? ''} onChange={(e) => onEdit({ units: e.target.value ? Number(e.target.value) : null })} className={inputCls} />
          </div>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-[1.2fr_1fr_1fr_2fr]">
            <select aria-label={`Class ${n} day`} value={r.day ?? ''} onChange={(e) => onEdit({ day: e.target.value === '' ? null : Number(e.target.value) })} className={`${inputCls} col-span-2 lg:col-span-1`}>
              <option value="">Day…</option>{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
            </select>
            <input aria-label={`Class ${n} start time`} type="time" value={r.start} onChange={(e) => onEdit({ start: e.target.value })} className={inputCls} />
            <input aria-label={`Class ${n} end time`} type="time" value={r.end} onChange={(e) => onEdit({ end: e.target.value })} className={inputCls} />
            <select aria-label={`Class ${n} room`} value={r.no_room ? 'none' : r.room_id ?? ''} onChange={(e) => onEdit({ room_id: e.target.value === 'none' ? null : e.target.value || null, no_room: e.target.value === 'none', problems: r.problems.filter((p) => !/[Rr]oom/.test(p)) })} className={`${inputCls} col-span-2`}>
              <option value="">{r.room_text ? `Choose a room (“${r.room_text}”)` : 'Choose a room…'}</option>
              <option value="none">No room needed</option>
              {rooms.filter((o) => o.active).map((o) => <option key={o.id} value={o.id}>{roomLabel(o.id)}</option>)}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="text-ink-soft">Schedule name: {r.instructor || 'None detected'}</span>
            {who ? <span>Matched to {who}</span> : <span className="text-ink-soft">{msg}</span>}
            {l.faculty_id && <button type="button" className="font-semibold text-primary" onClick={() => onEdit({ faculty_id: null, faculty_match: 'matched' })}>Keep unassigned</button>}
          </div>
          {a && !bad && (
            <div className="flex flex-wrap gap-1.5 text-xs">
              <span className="rounded-full bg-success/10 px-2 py-0.5 font-semibold text-success">{a.occurrences} date{a.occurrences === 1 ? '' : 's'}</span>
              {a.calendar_skipped > 0 && <span className="rounded-full bg-surface-muted px-2 py-0.5 text-ink-soft">{a.calendar_skipped} skipped (exam weeks)</span>}
              {a.displaces > 0 && <span className="rounded-full bg-accent-light px-2 py-0.5 text-warning">replaces {a.displaces} ad hoc booking{a.displaces === 1 ? '' : 's'}</span>}
            </div>
          )}
        </div>
      )}
    </li>
  )
}
