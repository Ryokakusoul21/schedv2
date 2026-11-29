import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Clock, Desktop, EnvelopeSimple, LockKey, Moon, PencilSimple, Palette as PaletteIcon, SignOut, Sun, UserCircle } from '@phosphor-icons/react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { viewLabel } from '../lib/view'
import { PALETTES, usePalette, useTheme, type ThemePref } from '../lib/theme'
import ChangePassword from './ChangePassword'
import { NotificationSettings } from './Notifications'
import { Avatar, PhotoMenu } from '../components/AvatarEditor'
import { Button } from '../components/ui'
import { FormError, inputCls } from '../components/form'

/** Account settings: profile card + side menu on the left, section cards on the right (stacked on phones). */
type Tab = 'account' | 'password' | 'appearance'
const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: 'account', label: 'Account', icon: <UserCircle size={20} /> },
  { id: 'password', label: 'Password', icon: <LockKey size={20} /> },
  { id: 'appearance', label: 'Appearance', icon: <PaletteIcon size={20} /> },
]
// Older links (profile menu, bookmarks) still land on the right tab.
const LEGACY: Record<string, Tab> = { profile: 'account', notifications: 'account', security: 'password' }

const useAuthUser = () => useQuery({ queryKey: ['auth-user'], queryFn: async () => (await supabase.auth.getUser()).data.user })

/** "Today at 5:06 PM" or "26 Nov 2026, 5:06 PM". */
function lastSignIn(iso?: string | null) {
  if (!iso) return null
  const d = new Date(iso), time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  return d.toDateString() === new Date().toDateString() ? `Today at ${time}` : `${d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}, ${time}`
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return <section className="acct-card"><header><h2>{title}</h2>{hint && <p>{hint}</p>}</header>{children}</section>
}

function ProfileCard({ onEdit }: { onEdit: () => void }) {
  const { profile } = useAuth()
  const user = useAuthUser().data
  const seen = lastSignIn(user?.last_sign_in_at)
  return (
    <section className="acct-profile">
      <div className="acct-banner" />
      <Avatar className="acct-profile-avatar" />
      <h1>{profile?.full_name}</h1>
      <div className="acct-chips">{(profile?.roles ?? []).map((r) => <span key={r} className="acct-chip">{viewLabel[r]}</span>)}</div>
      <p className="acct-profile-meta">{user?.email}</p>
      {seen && <p className="acct-profile-meta"><Clock size={14} />Last sign-in {seen}</p>}
      <div className="acct-profile-actions">
        <PhotoMenu />
        <Button variant="outline" className="w-full" onClick={onEdit}><PencilSimple size={18} />Edit profile</Button>
      </div>
    </section>
  )
}

function NameRow({ startEditing }: { startEditing: boolean }) {
  const { profile } = useAuth()
  const qc = useQueryClient()
  const [editing, setEditing] = useState(startEditing)
  const [name, setName] = useState(profile?.full_name ?? '')
  useEffect(() => { if (startEditing) { setEditing(true); setName(profile?.full_name ?? '') } }, [startEditing, profile?.full_name])
  const save = useMutation({
    mutationFn: async () => { const { error } = await supabase.rpc('set_full_name', { p_name: name }); if (error) throw new Error(error.message) },
    onSuccess: () => { setEditing(false); void qc.invalidateQueries({ queryKey: ['profile'] }) },
  })
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate() }
  if (!editing) return (
    <div className="acct-row">
      <div className="acct-info"><span>Name</span><strong>{profile?.full_name}</strong></div>
      <button type="button" className="acct-edit" aria-label="Edit name" onClick={() => { setName(profile?.full_name ?? ''); setEditing(true) }}><PencilSimple size={18} /></button>
    </div>
  )
  return (
    <form onSubmit={submit} className="space-y-2">
      <label className="acct-info"><span>Name</span><input autoFocus required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={`${inputCls} mt-1 max-w-md`} /></label>
      <FormError error={save.error} />
      <div className="flex gap-2">
        <Button type="submit" className="min-h-10 px-4 text-sm" disabled={save.isPending || name.trim() === profile?.full_name}>{save.isPending ? 'Saving…' : 'Save'}</Button>
        <Button type="button" variant="outline" className="min-h-10 px-4 text-sm" onClick={() => setEditing(false)}>Cancel</Button>
      </div>
    </form>
  )
}

function AccountTab({ editName }: { editName: boolean }) {
  const { profile } = useAuth()
  const user = useAuthUser().data
  const deptId = profile?.department_id
  const dept = useQuery({
    queryKey: ['department-name', deptId], enabled: !!deptId,
    queryFn: async () => { const { data, error } = await supabase.from('departments').select('name').eq('id', deptId!).single(); if (error) throw error; return data.name as string },
  })
  return (
    <>
      <Section title="Account" hint="Email and roles are managed by your Super Administrator.">
        <div className="space-y-4">
          <NameRow startEditing={editName} />
          <div className="acct-grid">
            <div className="acct-info"><span>Email <LockKey size={12} /></span><strong>{user?.email ?? '—'}</strong></div>
            <div className="acct-info"><span>Roles <LockKey size={12} /></span><strong>{(profile?.roles ?? []).map((r) => viewLabel[r]).join(', ') || 'No roles'}</strong></div>
            {deptId && <div className="acct-info"><span>Department <LockKey size={12} /></span><strong>{dept.data ?? (dept.isError ? 'Could not load' : '…')}</strong></div>}
          </div>
        </div>
      </Section>
      <div className="space-y-2"><h3 className="acct-sub">Notifications</h3><NotificationSettings /></div>
    </>
  )
}

function Appearance() {
  const { pref, choose } = useTheme()
  const { palette, choose: pick } = usePalette()
  const modes: [ThemePref, string, ReactNode][] = [['light', 'Light', <Sun size={18} />], ['dark', 'Dark', <Moon size={18} />], ['system', 'Match device', <Desktop size={18} />]]
  return (
    <>
      <Section title="Mode" hint="Saved in this browser.">
        <div className="acct-modes" role="radiogroup" aria-label="Mode">
          {modes.map(([v, l, i]) => <button key={v} type="button" role="radio" aria-checked={pref === v} onClick={() => choose(v)}>{i}{l}</button>)}
        </div>
      </Section>
      <Section title="Colour palette" hint="Changes buttons, links, highlights and the sidebar.">
        <div className="acct-palettes" role="radiogroup" aria-label="Colour palette">
          {PALETTES.map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={palette === p.id} onClick={() => pick(p.id)} className="acct-palette">
              <span className="acct-palette-preview" style={{ background: `linear-gradient(135deg, ${p.swatch[0]} 55%, ${p.swatch[1]})` }}>
                <span className="acct-palette-bar" /><span className="acct-palette-bar short" />
                {palette === p.id && <span className="acct-palette-check"><Check size={14} weight="bold" /></span>}
              </span>
              <span className="acct-palette-name">{p.name}</span>
            </button>
          ))}
        </div>
      </Section>
    </>
  )
}

export default function Account() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('tab') ?? ''
  const tab: Tab = TABS.find((t) => t.id === raw)?.id ?? LEGACY[raw] ?? 'account'
  const go = (t: Tab, edit = false) => setParams(edit ? { tab: t, edit: '1' } : { tab: t }, { replace: true })
  return (
    <div className="workspace-page acct">
      <div className="acct-layout">
        <aside className="acct-side">
          <ProfileCard onEdit={() => go('account', true)} />
          <nav className="acct-nav" aria-label="Account settings">
            {TABS.map((t) => (
              <button key={t.id} type="button" aria-current={tab === t.id ? 'page' : undefined} onClick={() => go(t.id)}>{t.icon}<span>{t.label}</span></button>
            ))}
            <button type="button" className="acct-signout" onClick={() => void supabase.auth.signOut()}><SignOut size={20} /><span>Sign out</span></button>
          </nav>
        </aside>
        <div className="acct-body">
          <h2 className="acct-title">{TABS.find((t) => t.id === tab)!.label}</h2>
          {tab === 'account' && <AccountTab editName={params.get('edit') === '1'} />}
          {tab === 'password' && <ChangePassword embedded />}
          {tab === 'appearance' && <Appearance />}
        </div>
      </div>
    </div>
  )
}
