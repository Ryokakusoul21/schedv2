import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Bell, Check, Checks, Info, Clock, WarningCircle, X } from '@phosphor-icons/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { useNotifications } from '../hooks/useData'
import { useUnread } from '../hooks/useStaffData'
import { noticeLink, noticeTone, type NoticeTone, type Payload } from '../lib/notify'
import { Skeleton, cx } from './ui'

const TZ = 'Asia/Manila'
const dayKey = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(iso))
function ago(iso: string) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 6e4)
  if (m < 1) return 'Just now'
  if (m < 60) return `${m} minute${m > 1 ? 's' : ''} ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} hour${h > 1 ? 's' : ''} ago`
  const d = Math.round(h / 24)
  return d < 7 ? `${d} day${d > 1 ? 's' : ''} ago` : new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: TZ })
}
const TONE: Record<NoticeTone, { label: string; icon: JSX.Element }> = {
  attention: { label: 'Attention', icon: <WarningCircle size={16} weight="fill" /> },
  reminder: { label: 'Reminder', icon: <Clock size={16} weight="fill" /> },
  update: { label: 'Update', icon: <Info size={16} weight="fill" /> },
}

/** Bell with a dropdown panel of recent notifications (reference design 2026-11-22). */
export function NotificationPanel() {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<'all' | 'unread'>('all')
  const wrap = useRef<HTMLDivElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const unread = useUnread().data ?? 0
  const q = useNotifications()
  const qc = useQueryClient()
  const { profile } = useAuth()
  const done = () => { void qc.invalidateQueries({ queryKey: ['notifications'] }); void qc.invalidateQueries({ queryKey: ['unread'] }) }
  const markOne = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id); if (error) throw error },
    onSuccess: done,
  })
  const markAll = useMutation({
    mutationFn: async () => { const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', profile!.id).is('read_at', null); if (error) throw error },
    onSuccess: done,
  })

  useEffect(() => {
    if (!open) return
    const out = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus() } }
    document.addEventListener('pointerdown', out); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', esc) }
  }, [open])

  const items = (q.data ?? []).filter(n => tab === 'all' || !n.read_at).slice(0, 30)
  const today = dayKey(new Date().toISOString())
  const groups = [['Today', items.filter(n => dayKey(n.created_at) === today)], ['Earlier', items.filter(n => dayKey(n.created_at) !== today)]] as const

  return <div className="np" ref={wrap}>
    <button ref={btn} type="button" className={cx('np-bell', open && 'is-open')} aria-haspopup="dialog" aria-expanded={open}
      aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} onClick={() => setOpen(o => !o)}>
      <Bell size={22} />
      {unread > 0 && <span className="np-count">{unread > 9 ? '9+' : unread}</span>}
    </button>

    {open && <div className="np-panel" role="dialog" aria-label="Notifications">
      <header className="np-head">
        <h2>Notifications</h2>
        {unread > 0 && <span className="np-new">{unread} new</span>}
        <button type="button" className="np-close" aria-label="Close notifications" onClick={() => setOpen(false)}><X size={16} /></button>
      </header>
      <div className="np-tabs" role="tablist" aria-label="Filter notifications">
        <button role="tab" aria-selected={tab === 'all'} onClick={() => setTab('all')}>All updates</button>
        <button role="tab" aria-selected={tab === 'unread'} onClick={() => setTab('unread')}>Unread{unread ? ` (${unread})` : ''}</button>
      </div>

      <div className="np-list">
        {q.isLoading ? <div className="space-y-2 p-3"><Skeleton className="h-16" /><Skeleton className="h-16" /></div>
          : q.isError ? <p className="np-empty">Notifications couldn’t load. <button type="button" onClick={() => q.refetch()}>Retry</button></p>
          : !items.length ? <p className="np-empty"><Check size={16} weight="bold" />{tab === 'unread' ? 'No unread notifications.' : 'You’re all caught up.'}</p>
          : groups.map(([label, list]) => list.length > 0 && <section key={label} aria-label={label}>
            <h3 className="np-group">{label}<span>{list.length}</span></h3>
            <ul>{list.map(n => {
              const tone = noticeTone(n.type), isNew = !n.read_at
              return <li key={n.id} className={cx('np-item', `is-${tone}`, isNew && 'is-new')}>
                <span className="np-icon" aria-hidden="true">{TONE[tone].icon}</span>
                <div className="min-w-0 flex-1">
                  <p className="np-meta">{TONE[tone].label} · <time dateTime={n.created_at}>{ago(n.created_at)}</time>{isNew && <span className="np-dot-new">New</span>}</p>
                  <p className="np-title">{n.title}</p>
                  {n.body && <p className="np-body">{n.body}</p>}
                  <Link to={noticeLink(n.type, n.payload as Payload)} className="np-link" onClick={() => { if (isNew) markOne.mutate(n.id); setOpen(false) }}>View details<ArrowUpRight size={13} aria-hidden="true" /></Link>
                </div>
                {isNew && <button type="button" className="np-read" aria-label={`Mark "${n.title}" as read`} title="Mark as read" onClick={() => markOne.mutate(n.id)}><Check size={15} /></button>}
              </li>
            })}</ul>
          </section>)}
      </div>

      <footer className="np-foot">
        <button type="button" disabled={!unread || markAll.isPending} onClick={() => markAll.mutate()}><Checks size={15} />Mark all as read</button>
        <Link to="/notifications" onClick={() => setOpen(false)}>View all notifications<ArrowRight size={13} aria-hidden="true" /></Link>
      </footer>
    </div>}
  </div>
}
