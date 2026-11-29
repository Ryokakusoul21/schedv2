import { useMemo, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus, Users as UsersIcon } from '@phosphor-icons/react'
import { useAdminUsers, useCreateUser, useDepartments, useResetPassword, useSetActive, useUpdateProfile } from '../hooks/useStaffData'
import { useAuth } from '../lib/auth'
import { Button, Card, EmptyState, ErrorState, SectionTitle, Skeleton, cx } from '../components/ui'
import { ConfirmButton, Field, FormError, inputCls } from '../components/form'
import { TempPasswordCard } from '../components/TempPassword'
import type { AdminUser, Role } from '../lib/types'

const ROLES: { v: Role; label: string }[] = [
  { v: 'faculty', label: 'Faculty' }, { v: 'dept_head', label: 'Head of Department' }, { v: 'registrar', label: 'Registrar' }, { v: 'admin', label: 'Super Administrator' },
]
const roleText = (r: Role[]) => (r.length ? r.map((x) => ROLES.find((y) => y.v === x)?.label ?? x).join(', ') : 'No role yet')
type Temp = { name: string; password: string; emailedTo?: string }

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
            onConfirm={() => reset.mutate(p.id, { onSuccess: (r) => { onTemp({ name: r.name, password: r.temporary_password, emailedTo: r.emailed ? r.email : undefined }); onClose() } })} />
        </div>
      )}
    </div>
  )
}

function CreateUserForm({ onDone, onCreated }: { onDone: () => void; onCreated: (t: Temp) => void }) {
  const depts = useDepartments()
  const create = useCreateUser()
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [dept, setDept] = useState('')
  const [roles, setRoles] = useState<Role[]>(['faculty'])
  const submit = (e: FormEvent) => {
    e.preventDefault()
    create.mutate({ email, full_name: name, department_id: dept || null, roles }, { onSuccess: (r) => { onCreated({ name: name.trim(), password: r.temporary_password, emailedTo: r.emailed ? email.trim() : undefined }); onDone() } })
  }
  return (
    <Card className="p-4">
      <h3 className="mb-3 font-semibold">Add user</h3>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Full name"><input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} /></Field>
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
    </Card>
  )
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

  const rows = useMemo(() => {
    const s = search.trim().toLowerCase()
    return (q.data ?? []).filter((p) => (!awaiting || (p.active && p.roles.length === 0)) && (!s || p.full_name.toLowerCase().includes(s) || (p.email ?? '').toLowerCase().includes(s)))
  }, [q.data, search, awaiting])
  const dName = (id: string | null) => depts.data?.find((d) => d.id === id)?.name

  return (
    <div className="workspace-page staff-workspace user-directory space-y-4">
      <SectionTitle action={!adding && <Button className="min-h-10 px-3 text-sm" onClick={() => setAdding(true)}><Plus size={18} weight="bold" /> Add user</Button>}>Users</SectionTitle>
      {temp && <TempPasswordCard name={temp.name} password={temp.password} emailedTo={temp.emailedTo} onDone={() => setTemp(null)} />}
      {adding && <CreateUserForm onDone={() => setAdding(false)} onCreated={setTemp} />}
      <div className="staff-filterbar">
        <input type="search" aria-label="Search users" placeholder="Search name or email" value={search} onChange={(e) => setSearch(e.target.value)} className={inputCls} />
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
          <div className="user-directory-columns" aria-hidden="true"><span>Staff member</span><span>Department / roles</span><span>Access</span><span /></div>
          {rows.map((p) => (
            <div key={p.id}>
              <button className="user-directory-row" aria-label={`Edit ${p.full_name}`} aria-expanded={open === p.id} onClick={() => setOpen(open === p.id ? null : p.id)}>
                <span className="min-w-0"><strong className={cx(!p.active && 'text-ink-soft')}>{p.full_name}</strong><small>{p.email ?? 'Email unavailable'}</small></span>
                <span className="min-w-0"><span>{dName(p.department_id) ?? 'No department'}</span><small>{roleText(p.roles)}</small></span>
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
