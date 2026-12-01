import { useMemo, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowDown, DownloadSimple, FileArrowUp, Plus, Users as UsersIcon } from '@phosphor-icons/react'
import { useAdminUsers, useCreateUser, useDepartments, useResetPassword, useSetActive, useUpdateProfile } from '../hooks/useStaffData'
import { useAuth } from '../lib/auth'
import { Button, Card, EmptyState, ErrorState, SectionTitle, Skeleton, cx } from '../components/ui'
import { ConfirmButton, Field, FormError, inputCls } from '../components/form'
import { TempPasswordCard } from '../components/TempPassword'
import { Dialog } from '../components/Dialog'
import type { AdminUser, Role } from '../lib/types'
import { downloadText } from '../lib/image'
import { cellsToTable, parseCsv } from '../../supabase/functions/_shared/schedule.ts'
import { detectFile } from '../lib/fileKind'
import { csvCell } from '../lib/campus'

const ROLES: { v: Role; label: string }[] = [
  { v: 'faculty', label: 'Faculty' }, { v: 'dept_head', label: 'Head of Department' }, { v: 'registrar', label: 'Registrar' }, { v: 'admin', label: 'Super Administrator' },
]
const roleText = (r: Role[]) => (r.length ? r.map((x) => ROLES.find((y) => y.v === x)?.label ?? x).join(', ') : 'No role yet')
type Temp = { name: string; password: string; emailedTo?: string; emailStatus?: 'success' | 'pending' | 'declined'; emailReason?: string }
type ImportRow = { line: number; name: string; email: string; department: string; roles: Role[]; error?: string }

function RolePicker({ value, onChange }: { value: Role[]; onChange: (r: Role[]) => void }) {
  return (
    <fieldset className="grid grid-cols-2 gap-1">
      <legend className="mb-1 text-sm font-medium">Roles</legend>
      {ROLES.map((r) => (
        <label key={r.v} className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" className="h-5 w-5" checked={value.includes(r.v)} onChange={(e) => onChange(e.target.checked ? [...value, r.v] : value.filter((x) => x !== r.v))} />
          {r.label}
        </label>
      ))}
    </fieldset>
  )
}

function UserEditor({ p, isSelf, onClose, onTemp }: { p: AdminUser; isSelf: boolean; onClose: () => void; onTemp: (t: Temp) => void }) {
  const depts = useDepartments()
  const up = useUpdateProfile()
  const setActiveFn = useSetActive()
  const reset = useResetPassword()
  const [roles, setRoles] = useState<Role[]>(p.roles)
  const [dept, setDept] = useState(p.department_id ?? '')
  const [active, setActive] = useState(p.active)
  const [err, setErr] = useState<unknown>(null)
  const busy = up.isPending || setActiveFn.isPending

  const save = async () => {
    setErr(null)
    try {
      // Deactivating also blocks the login itself, so it goes through the server function, before the other changes.
      if (active !== p.active) await setActiveFn.mutateAsync({ id: p.id, active })
      await up.mutateAsync({ id: p.id, patch: { roles, department_id: dept || null } })
      onClose()
    } catch (e) { setErr(e) }
  }

  return (
    <div className="space-y-3 border-t border-line bg-surface-muted/50 p-4">
      <RolePicker value={roles} onChange={setRoles} />
      <Field label="Department">
        <select value={dept} onChange={(e) => setDept(e.target.value)} className={inputCls}>
          <option value="">None</option>{depts.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </Field>
      <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
        <input type="checkbox" className="h-5 w-5" checked={active} disabled={isSelf} onChange={(e) => setActive(e.target.checked)} />
        Account active{isSelf && <span className="font-normal text-ink-soft"> (you can’t deactivate yourself)</span>}
      </label>
      {!active && <p className="text-xs text-ink-soft">Deactivating also stops this person from signing in.</p>}
      <FormError error={err} />
      <div className="flex gap-2">
        <Button className="flex-1" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Save changes'}</Button>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
      </div>
      {!isSelf && (
        <div className="space-y-2 border-t border-line pt-3">
          <div className="text-sm font-medium">Forgot their password?</div>
          <p className="text-xs text-ink-soft">Emails a new temporary password, changed at next sign-in.</p>
          <FormError error={reset.error} />
          <ConfirmButton label="Issue a new temporary password" confirmLabel="Tap again to confirm" disabled={reset.isPending}
            onConfirm={() => reset.mutate(p.id, { onSuccess: (r) => { onTemp({ name: r.name, password: r.temporary_password, emailedTo: r.emailed ? r.email : undefined, emailStatus: r.email_status, emailReason: r.email_reason }); onClose() } })} />
        </div>
      )}
    </div>
  )
}

function CreateUserForm({ onDone, onCreated }: { onDone: () => void; onCreated: (t: Temp) => void }) {
  const depts = useDepartments()
  const create = useCreateUser()
  const [email, setEmail] = useState('')
  const [lastName, setLastName] = useState('')
  const [givenName, setGivenName] = useState('')
  const [middleInitial, setMiddleInitial] = useState('')
  const [dept, setDept] = useState('')
  const [roles, setRoles] = useState<Role[]>(['faculty'])
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const initial = middleInitial.trim().replace(/\.$/, '')
    const name = `${lastName.trim()}, ${givenName.trim()}${initial ? ` ${initial}.` : ''}`
    create.mutate({ email, full_name: name, department_id: dept || null, roles }, { onSuccess: (r) => { onCreated({ name, password: r.temporary_password, emailedTo: r.emailed ? email.trim() : undefined, emailStatus: r.email_status, emailReason: r.email_reason }); onDone() } })
  }
  return (
    <Dialog title="Add account" onClose={onDone}>
      <form onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_8rem]">
          <Field label="Last name"><input required maxLength={60} autoComplete="family-name" value={lastName} onChange={(e) => setLastName(e.target.value)} className={inputCls} /></Field>
          <Field label="Given name"><input required maxLength={60} autoComplete="given-name" value={givenName} onChange={(e) => setGivenName(e.target.value)} className={inputCls} /></Field>
          <Field label="Middle initial" hint="Optional"><input maxLength={2} aria-label="Middle initial (optional)" value={middleInitial} onChange={(e) => setMiddleInitial(e.target.value)} className={inputCls} /></Field>
        </div>
        <Field label="School email" hint="Used to sign in. The temporary password is emailed here.">
          <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Department">
          <select value={dept} onChange={(e) => setDept(e.target.value)} className={inputCls}>
            <option value="">None</option>{depts.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </Field>
        <RolePicker value={roles} onChange={setRoles} />
        <FormError error={create.error} />
        <div className="flex gap-2">
          <Button type="submit" className="flex-1" disabled={create.isPending}>{create.isPending ? 'Creating…' : 'Create account'}</Button>
          <Button type="button" variant="ghost" onClick={onDone}>Cancel</Button>
        </div>
      </form>
    </Dialog>
  )
}

function BulkImport({ departments, onClose, onCreated }: { departments: { id: string; name: string }[]; onClose: () => void; onCreated: () => void }) {
  const create = useCreateUser()
  const [rows, setRows] = useState<ImportRow[] | null>(null)
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState('')
  const [results, setResults] = useState<{ row: ImportRow; password?: string; emailStatus: 'success' | 'pending' | 'declined'; error?: string }[] | null>(null)
  const [error, setError] = useState('')
  const template = '\uFEFFLast name,Given name,Middle initial,Email,Department,Roles\r\nCruz,Jane,M.,jane.cruz@gsct.edu.ph,College of Informatics and Computing Sciences,Faculty\r\n'
  const readFile = async (file: File) => {
    setError(''); setRows(null)
    try {
      const kind = await detectFile(file)
      if (kind === 'xls') throw new Error('Save the old Excel file as .xlsx and try again.')
      if (kind !== 'csv' && kind !== 'excel') throw new Error('Choose a CSV or Excel file.')
      const table = kind === 'excel' ? cellsToTable((await (await import('read-excel-file/browser')).readSheet(file)) as unknown[][]) : parseCsv(await file.text())
      const heads = (table[0] ?? []).map(x => String(x ?? '').trim().toLowerCase())
      const col = (...names: string[]) => heads.findIndex(x => names.includes(x))
      const ni = col('name', 'full name'), li = col('last name', 'surname'), gi = col('given name', 'first name'), mi = col('middle initial', 'middle initial.'), ei = col('email', 'school email'), di = col('department', 'department name'), ri = col('roles', 'role')
      const splitName = li >= 0 && gi >= 0
      if ((!splitName && ni < 0) || ei < 0 || di < 0) throw new Error('Include Last name, Given name, Email, and Department columns, or use a single Name column. Roles are optional.')
      if (table.length < 2) throw new Error('The file has no account rows.')
      if (table.length > 501) throw new Error('Import up to 500 accounts at a time.')
      const imported = table.slice(1).map((r, i) => {
        const last = splitName ? String(r[li] ?? '').trim() : '', given = splitName ? String(r[gi] ?? '').trim() : ''
        const initial = splitName && mi >= 0 ? String(r[mi] ?? '').trim().replace(/\.$/, '') : ''
        const name = splitName ? `${last}, ${given}${initial ? ` ${initial}.` : ''}` : String(r[ni] ?? '').trim()
        const email = String(r[ei] ?? '').trim().toLowerCase(), department = String(r[di] ?? '').trim()
        const rawRoles = ri < 0 ? '' : String(r[ri] ?? '').trim()
        const tokens = rawRoles ? rawRoles.split(/[;,|]/).map(x => x.trim()).filter(Boolean) : []
        const parsedRoles = tokens.map(x => ROLES.find(a => a.label.toLowerCase() === x.toLowerCase() || a.v === x.toLowerCase())?.v)
        const roles = rawRoles ? parsedRoles.filter((x): x is Role => !!x) : ['faculty' as Role]
        const issues = [splitName && !last ? 'Enter a last name.' : '', splitName && !given ? 'Enter a given name.' : '', !splitName && name.length < 2 ? 'Enter a name.' : '', !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? 'Enter a valid email.' : '', !departments.some(d => d.name.toLowerCase() === department.toLowerCase()) ? 'Department must match a listed department.' : '', rawRoles && (roles.length === 0 || parsedRoles.some(x => !x)) ? 'Roles must match the template.' : ''].filter(Boolean)
        return { line: i + 2, name, email, department, roles, error: issues.join(' ') || undefined }
      }).filter(r => r.name || r.email || r.department)
      const seen = new Set<string>()
      for (const row of imported) { if (seen.has(row.email)) row.error = [row.error, 'Duplicate email in this file.'].filter(Boolean).join(' '); seen.add(row.email) }
      setRows(imported)
    } catch (e) { setError((e as Error).message || 'Could not read this file.') }
  }
  const run = async () => {
    if (!rows) return
    setRunning(true); const output: { row: ImportRow; password?: string; emailStatus: 'success' | 'pending' | 'declined'; error?: string }[] = []
    const ready = rows.filter(r => !r.error)
    for (let i = 0; i < ready.length; i++) {
      const row = ready[i]; setProgress(`Creating ${i + 1} of ${ready.length}`)
      try {
        const result = await create.mutateAsync({ email: row.email, full_name: row.name, department_id: departments.find(d => d.name.toLowerCase() === row.department.toLowerCase())!.id, roles: row.roles })
        output.push({ row, password: result.temporary_password, emailStatus: result.email_status })
      } catch (e) { output.push({ row, emailStatus: 'declined', error: (e as Error).message }) }
    }
    setResults(output); setRunning(false); onCreated()
  }
  const exportCredentials = () => {
    const data = results?.filter(r => r.password).map(r => [r.row.name, r.row.email, r.row.department, r.emailStatus, r.password!]) ?? []
    downloadText('new-account-credentials.csv', '\uFEFF' + ['Name,Email,Department,Email status,Temporary password', ...data.map(r => r.map(csvCell).join(','))].join('\r\n'))
  }
  return <Card className="space-y-3 p-4">
    <div className="flex items-center justify-between gap-3"><h3 className="font-semibold">Bulk import accounts by department</h3><Button variant="ghost" className="min-h-10 px-3" onClick={onClose}>Close</Button></div>
    {!results && <>
      <p className="text-sm text-ink-soft">Each row belongs to one department. Required: Last name, Given name, Email, Department. Middle initial and Roles are optional. CSV and .xlsx, up to 500 accounts.</p>
      <Button variant="outline" className="min-h-10" onClick={() => downloadText('staff-accounts-template.csv', template)}><DownloadSimple size={18} />Download template</Button>
      <label className="flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-line text-sm font-semibold"><FileArrowUp size={20} />Choose CSV or Excel file<input className="sr-only" type="file" accept=".csv,.xlsx,.xls" onChange={e => { const f=e.target.files?.[0]; if (f) void readFile(f) }} /></label>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {rows && <>
        <p className="text-sm">{rows.filter(r=>!r.error).length} ready · {rows.filter(r=>r.error).length} with issues</p>
        <div className="max-h-56 overflow-auto rounded-xl border border-line">{rows.map(r=><div key={r.line} className="border-b border-line px-3 py-2 text-sm"><strong>Row {r.line} · {r.name || 'Name missing'}</strong><span className="ml-2 text-ink-soft">{r.department || 'No department'} · {r.email}</span>{r.error && <p className="text-danger">{r.error}</p>}</div>)}</div>
        <Button className="w-full" disabled={running || !rows.some(r=>!r.error)} onClick={()=>void run()}>{running ? progress : `Create ${rows.filter(r=>!r.error).length} accounts`}</Button>
      </>}
    </>}
    {results && <>
      <p className="text-sm font-semibold">{results.filter(r=>!r.error).length} accounts created · {results.filter(r=>r.emailStatus==='success').length} delivered · {results.filter(r=>r.emailStatus==='pending').length} pending · {results.filter(r=>r.emailStatus==='declined').length} declined</p>
      <div className="max-h-56 overflow-auto rounded-xl border border-line">{[...new Set(results.map(r=>r.row.department))].map(dept=><section key={dept}><h4 className="bg-surface-muted px-3 py-2 text-sm font-semibold">{dept}</h4>{results.filter(r=>r.row.department===dept).map((r,i)=><p key={r.row.email+i} className="px-3 py-2 text-sm">{r.row.name} · {r.error || r.emailStatus}{r.error && <span className="text-danger"> · {r.error}</span>}</p>)}</section>)}</div>
      {results.some(r=>r.password) && <Button variant="outline" className="w-full" onClick={exportCredentials}><DownloadSimple size={18} />Download one-time credentials</Button>}
      <p className="text-xs text-ink-soft">Keep the credentials file private. Temporary passwords are shown only once.</p>
      <Button className="w-full" onClick={onClose}>Done</Button>
    </>}
  </Card>
}

export default function Users() {
  const q = useAdminUsers()
  const depts = useDepartments()
  const { profile } = useAuth()
  const [params, setParams] = useSearchParams()
  const awaiting = params.get('filter') === 'awaiting'
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const adding = params.get('new') === '1'
  const setAdding = (value: boolean) => setParams(previous => { const next = new URLSearchParams(previous); if (value) next.set('new', '1'); else next.delete('new'); return next })
  const [temp, setTemp] = useState<Temp | null>(null)
  const [importing, setImporting] = useState(false)
  const [departmentFilter, setDepartmentFilter] = useState('')

  const rows = useMemo(() => {
    const s = search.trim().toLowerCase()
    return (q.data ?? []).filter((p) => (!awaiting || (p.active && p.roles.length === 0)) && (!departmentFilter || p.department_id === departmentFilter) && (!s || p.full_name.toLowerCase().includes(s) || (p.email ?? '').toLowerCase().includes(s)))
      .sort((a,b) => Date.parse(b.created_at ?? '') - Date.parse(a.created_at ?? '')
        || (depts.data?.find(d => d.id === a.department_id)?.name ?? '').localeCompare(depts.data?.find(d => d.id === b.department_id)?.name ?? '')
        || a.roles.map(role => ROLES.findIndex(r => r.v === role)).sort((x,y) => x-y).join(',').localeCompare(b.roles.map(role => ROLES.findIndex(r => r.v === role)).sort((x,y) => x-y).join(','))
        || a.full_name.localeCompare(b.full_name))
  }, [q.data, search, awaiting, departmentFilter, depts.data])
  const dName = (id: string | null) => depts.data?.find((d) => d.id === id)?.name

  return (
    <div className="workspace-page staff-workspace user-directory space-y-4">
      <SectionTitle action={<div className="flex flex-wrap gap-2">{!adding && !importing && <><Button variant="outline" className="min-h-10 px-3 text-sm" onClick={() => setImporting(true)}><FileArrowUp size={18} />Bulk import</Button><Button className="min-h-10 px-3 text-sm" onClick={() => setAdding(true)}><Plus size={18} weight="bold" /> Add user</Button></>}</div>}>Users</SectionTitle>
      {temp && <TempPasswordCard name={temp.name} password={temp.password} emailedTo={temp.emailedTo} emailStatus={temp.emailStatus} emailReason={temp.emailReason} onDone={() => setTemp(null)} />}
      {adding && <CreateUserForm onDone={() => setAdding(false)} onCreated={setTemp} />}
      {importing && <BulkImport departments={depts.data ?? []} onClose={() => setImporting(false)} onCreated={() => void q.refetch()} />}
      <div className="staff-filterbar">
        <input type="search" aria-label="Search users" placeholder="Search name or email" value={search} onChange={(e) => setSearch(e.target.value)} className={inputCls} />
        <select aria-label="Filter by department" className={inputCls + ' max-w-xs'} value={departmentFilter} onChange={e=>setDepartmentFilter(e.target.value)}><option value="">All departments</option>{depts.data?.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select>
        <Button variant={awaiting ? 'solid' : 'outline'} className="shrink-0 px-3 text-sm" aria-pressed={awaiting}
          onClick={() => setParams(awaiting ? {} : { filter: 'awaiting' })}>Awaiting role</Button>
      </div>
      {q.isLoading ? (
        [0, 1, 2].map((i) => <Skeleton key={i} className="h-16" />)
      ) : q.isError ? (
        <ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} />
      ) : !rows.length ? (
        <Card><EmptyState icon={<UsersIcon size={24} />} title={awaiting ? 'Nobody is waiting for a role' : 'No users found'} /></Card>
      ) : (
        <Card className="divide-y divide-line overflow-hidden">
          <div className="user-directory-columns" aria-hidden="true"><span>Staff member <ArrowDown size={14} className="inline" /> Newest · department · role</span><span>Department / roles</span><span>Email delivery</span><span>Access</span><span /></div>
          {rows.map((p) => (
            <div key={p.id}>
              <button className="user-directory-row" aria-label={`Edit ${p.full_name}`} aria-expanded={open === p.id} onClick={() => setOpen(open === p.id ? null : p.id)}>
                <span className="min-w-0"><strong className={cx(!p.active && 'text-ink-soft')}>{p.full_name}</strong><small>{p.email ?? 'Email unavailable'}</small></span>
                <span className="min-w-0"><span>{dName(p.department_id) ?? 'No department'}</span><small>{roleText(p.roles)}</small></span>
                <span className={cx('staff-access', p.email_status === 'success' ? 'text-success' : p.email_status === 'declined' ? 'text-danger' : 'text-warning')}>{p.email_status ? p.email_status === 'success' ? 'Success' : p.email_status === 'declined' ? 'Declined' : 'Pending' : 'No email yet'}</span>
                <span className={cx('staff-access', p.active && !p.roles.length && 'text-warning')}>{!p.active ? 'Inactive' : !p.roles.length ? 'Needs role' : p.must_change_password ? 'Temporary password' : 'Active'}</span>
                <span className="text-primary text-sm font-semibold">{open === p.id ? 'Close' : 'Edit'}</span>
              </button>
              {open === p.id && <UserEditor key={p.id} p={p} isSelf={p.id === profile?.id} onClose={() => setOpen(null)} onTemp={setTemp} />}
            </div>
          ))}
        </Card>
      )}
    </div>
  )
}
