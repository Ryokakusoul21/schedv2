import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { UsersThree, CaretDown, MagnifyingGlass, WarningCircle, Check, X, Plus } from '@phosphor-icons/react'
import { useDepartments, usePeople, useWrite, type Department } from '../hooks/useStaffData'
import { Button, Card, EmptyState, ErrorState, SectionTitle, Skeleton } from '../components/ui'
import { FormError, inputCls } from '../components/form'

type Person = { id: string; full_name: string }
type Status = 'none' | 'partial' | 'ok'
const statusOf = (d: Department): Status => (!d.head_id ? 'none' : !d.deputy_id ? 'partial' : 'ok')
const STATUS_LABEL: Record<Status, string> = { none: 'No head', partial: 'No deputy', ok: 'Fully set up' }
const RANK: Record<Status, number> = { none: 0, partial: 1, ok: 2 }

/** Searchable person picker. Only Department Heads are offered (passed in by the page). */
function PersonPicker({ label, value, options, disabled, onPick }: {
  label: string; value: string | null; options: Person[]; disabled?: boolean; onPick: (id: string | null) => void
}) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const box = useRef<HTMLDivElement>(null)
  const current = options.find((p) => p.id === value)
  const shown = options.filter((p) => p.full_name.toLowerCase().includes(q.trim().toLowerCase()))

  useEffect(() => {
    if (!open) return
    const off = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', off); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', off); document.removeEventListener('keydown', esc) }
  }, [open])

  const choose = (id: string | null) => { setOpen(false); setQ(''); if (id !== value) onPick(id) }

  return (
    <div className="dd-picker" ref={box}>
      <button type="button" className={`dd-picker-btn${current ? '' : ' is-empty'}`} aria-label={`${label}: ${current?.full_name ?? 'Not assigned'}`}
        aria-expanded={open} aria-haspopup="listbox" disabled={disabled} onClick={() => setOpen((o) => !o)}>
        <span>{current?.full_name ?? (value ? 'Unknown person' : `Assign ${label.toLowerCase()}`)}</span><CaretDown size={14} />
      </button>
      {open && (
        <div className="dd-picker-pop" role="dialog" aria-label={`Choose ${label.toLowerCase()}`}>
          <label className="dd-picker-search"><MagnifyingGlass size={16} />
            <input autoFocus placeholder="Search Department Heads…" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <ul role="listbox" aria-label={label}>
            {shown.map((p) => (
              <li key={p.id}><button type="button" role="option" aria-selected={p.id === value} onClick={() => choose(p.id)}>
                <span className="dd-initials">{p.full_name.split(/\s+/).map((s) => s[0]).slice(0, 2).join('').toUpperCase()}</span>
                <span className="flex-1">{p.full_name}</span>{p.id === value && <Check size={16} />}
              </button></li>
            ))}
            {!shown.length && <li className="dd-picker-none">{options.length ? 'No matching people' : 'No one has the Department Head role yet'}</li>}
          </ul>
          {value && <button type="button" className="dd-picker-clear" onClick={() => choose(null)}><X size={14} /> Remove {label.toLowerCase()}</button>}
        </div>
      )}
    </div>
  )
}

const MAX_PROGRAM = 80
const clean = (s: string) => s.trim().replace(/\s+/g, ' ').slice(0, MAX_PROGRAM)

// Inline program list: add (comma or newline separated), rename on double-click, remove with undo.
function ProgramEditor({ dept, busy, onSave }: { dept: Department; busy: boolean; onSave: (next: string[]) => void }) {
  const list = dept.programs ?? []
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState<number | null>(null)
  const [undo, setUndo] = useState<{ name: string; at: number } | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => { if (!undo) return; const t = setTimeout(() => setUndo(null), 5000); return () => clearTimeout(t) }, [undo])

  const has = (n: string, skip = -1) => list.some((p, i) => i !== skip && p.toLowerCase() === n.toLowerCase())
  const addMany = () => {
    const names = [...new Set(draft.split(/[,\n]/).map(clean).filter(Boolean))].filter((n) => !has(n))
    if (!names.length) { setErr(draft.trim() ? 'Already listed' : ''); return }
    onSave([...list, ...names]); setDraft(''); setErr('')
  }
  const rename = (i: number, v: string) => {
    const n = clean(v); setEditing(null)
    if (!n || n === list[i]) return
    if (has(n, i)) { setErr('Already listed'); return }
    onSave(list.map((p, j) => (j === i ? n : p))); setErr('')
  }
  const remove = (i: number) => { setUndo({ name: list[i], at: i }); onSave(list.filter((_, j) => j !== i)) }
  const restore = () => {
    if (!undo || has(undo.name)) return setUndo(null)
    const next = [...list]; next.splice(Math.min(undo.at, next.length), 0, undo.name); onSave(next); setUndo(null)
  }

  return (
    <div className="dd-prog-edit">
      <ul aria-label={`${dept.name} programs`}>
        {list.map((p, i) => (
          <li key={p}>
            {editing === i ? (
              <input autoFocus defaultValue={p} maxLength={MAX_PROGRAM} aria-label={`Rename ${p}`}
                onBlur={(e) => rename(i, e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setEditing(null) }} />
            ) : (
              <>
                <button type="button" className="dd-prog-name" title="Double-click to rename" onDoubleClick={() => setEditing(i)}>{p}</button>
                <button type="button" aria-label={`Remove ${p}`} disabled={busy} onClick={() => remove(i)}><X size={12} /></button>
              </>
            )}
          </li>
        ))}
        <li className="dd-prog-add">
          {adding ? (
            <input autoFocus value={draft} placeholder="Program name" aria-label="New program name" maxLength={400}
              onChange={(e) => { setDraft(e.target.value); setErr('') }}
              onPaste={(e) => { const t = e.clipboardData.getData('text'); if (t.includes('\n')) { e.preventDefault(); setDraft((d) => d + t.replace(/\n/g, ',')) } }}
              onBlur={() => { if (!draft.trim()) setAdding(false) }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addMany() } if (e.key === 'Escape') { setDraft(''); setAdding(false) } }} />
          ) : (
            <button type="button" disabled={busy} onClick={() => setAdding(true)}><Plus size={12} /> Add program</button>
          )}
        </li>
      </ul>
      {err && <p className="dd-prog-err" role="alert">{err}</p>}
      {undo && <p className="dd-prog-undo" role="status">Removed {undo.name} <button type="button" onClick={restore}>Undo</button></p>}
    </div>
  )
}

export default function Departments() {
  const depts = useDepartments()
  const people = usePeople()
  const w = useWrite('departments', ['departments'])
  const [name, setName] = useState('')
  const [search, setSearch] = useState('')
  // Only active Department Heads can approve, so only they can be head or deputy.
  const heads: Person[] = people.data?.filter((p) => p.active && p.roles.includes('dept_head')) ?? []

  const add = (e: FormEvent) => {
    e.preventDefault()
    if (name.trim()) w.insert.mutate({ name: name.trim() }, { onSuccess: () => setName('') })
  }
  const pick = (d: Department, key: 'head_id' | 'deputy_id', v: string | null) => {
    const patch: Partial<Department> = { [key]: v }
    if (key === 'head_id' && v && v === d.deputy_id) patch.deputy_id = null // one person can't be both
    w.update.mutate({ id: d.id, patch })
  }

  const all = depts.data ?? []
  const rows = useMemo(() => [...all]
    .filter((d) => d.name.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => RANK[statusOf(a)] - RANK[statusOf(b)] || a.name.localeCompare(b.name)), [all, search])
  const ready = all.filter((d) => d.head_id).length
  const noHead = all.length - ready

  return (
    <div className="workspace-page staff-workspace dd-page space-y-4">
      <div className="dd-head">
        <div>
          <SectionTitle>Departments</SectionTitle>
          {!!all.length && <p className="dd-summary"><strong>{ready} of {all.length}</strong> departments can approve room requests</p>}
        </div>
      </div>

      {noHead > 0 && (
        <div className="dd-alert" role="status">
          <WarningCircle size={22} weight="fill" />
          <div><strong>{noHead === 1 ? '1 department has' : `${noHead} departments have`} no head.</strong>
            <span> Room requests for {noHead === 1 ? 'its' : 'their'} rooms can’t be approved until a head is assigned.</span></div>
        </div>
      )}

      <div className="dd-toolbar">
        <label className="dd-search"><MagnifyingGlass size={16} />
          <input placeholder="Search departments…" aria-label="Search departments" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <form onSubmit={add} className="dd-add">
          <input aria-label="New department name" placeholder="New department name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} className={inputCls} />
          <Button type="submit" disabled={w.insert.isPending || !name.trim()}>Add</Button>
        </form>
      </div>
      <FormError error={w.insert.error ?? w.update.error} />

      {depts.isLoading ? (
        [0, 1, 2].map((i) => <Skeleton key={i} className="h-14" />)
      ) : depts.isError ? (
        <ErrorState message={(depts.error as Error).message} onRetry={() => depts.refetch()} />
      ) : !all.length ? (
        <Card><EmptyState icon={<UsersThree size={24} />} title="No departments yet" /></Card>
      ) : (
        <Card className="dd-table">
          <div className="dd-row dd-row--head" aria-hidden>
            <span>Department</span><span>Head</span>
            <span title="Receives requests the head doesn’t answer in time.">Deputy <span className="dd-hint">ⓘ</span></span>
            <span>Status</span>
          </div>
          {rows.map((d) => {
            const s = statusOf(d)
            return (
              <div key={d.id} className={`dd-row dd-row--${s}`}>
                <div className="dd-name"><span className={`dd-dot dd-dot--${s}`} aria-hidden />
                  <div className="min-w-0"><strong>{d.name}</strong>
                    <details className="dd-programs"><summary className={d.programs?.length ? '' : 'dd-programs-empty'}>
                      {d.programs?.length ? `${d.programs.length} ${d.programs.length === 1 ? 'program' : 'programs'}` : '+ Add programs'}</summary>
                      <ProgramEditor dept={d} busy={w.update.isPending} onSave={(programs) => w.update.mutate({ id: d.id, patch: { programs } })} />
                    </details></div>
                </div>
                <div><span className="dd-mlabel">Head</span>
                  <PersonPicker label="Head" value={d.head_id} options={heads} disabled={w.update.isPending} onPick={(v) => pick(d, 'head_id', v)} /></div>
                <div><span className="dd-mlabel">Deputy</span>
                  <PersonPicker label="Deputy" value={d.deputy_id} options={heads.filter((p) => p.id !== d.head_id)} disabled={w.update.isPending || !d.head_id} onPick={(v) => pick(d, 'deputy_id', v)} /></div>
                <div><span className={`dd-badge dd-badge--${s}`}>{STATUS_LABEL[s]}</span></div>
              </div>
            )
          })}
          {!rows.length && <p className="dd-empty">No departments match “{search}”.</p>}
        </Card>
      )}
    </div>
  )
}
