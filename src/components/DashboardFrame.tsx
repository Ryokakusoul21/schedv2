import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, CalendarBlank } from '@phosphor-icons/react'
import { useAuth } from '../lib/auth'
import { useView, viewLabel } from '../lib/view'

/** Shared dashboard frame for every workspace (Super Administrator, Registrar, Head of Department, Faculty). Decision 2026-11-22. */

const zone = 'Asia/Manila'

export function DashboardTile({ label, value, to, icon, note }: {
  label: string; value: ReactNode; to?: string; icon: ReactNode; note?: string
}) {
  const content = <><span className="campus-tile-label">{label}</span><span className="campus-tile-icon" aria-hidden="true">{icon}</span>
    <strong className="campus-tile-value">{value}</strong>{note && <span className="campus-tile-note">{note}</span>}
    {to && <ArrowUpRight size={14} className="campus-tile-arrow" aria-hidden="true" />}</>
  return to ? <Link className="campus-tile" to={to}>{content}</Link> : <div className="campus-tile">{content}</div>
}

interface Action { label: string; to: string; icon?: ReactNode }

export function DashboardFrame({ metrics, action, secondary, children }: {
  metrics: ReactNode; action: Action; secondary?: Action; children: ReactNode
}) {
  const { profile } = useAuth()
  const { view } = useView()
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: 'numeric', hourCycle: 'h23' }).format(new Date()))
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const name = profile?.full_name?.trim().replace(/^(Dr\.?|Prof\.?|Mr\.?|Mrs\.?|Ms\.?)\s+/i, '').split(/\s+/)[0]
  // Registrars own the academic calendar, so it is their default secondary action.
  const second = secondary ?? (view === 'registrar' ? { label: 'Academic year', to: '/calendar', icon: <CalendarBlank size={16} /> } : undefined)
  const date = new Date().toLocaleDateString('en-US', { timeZone: zone, weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })

  return <div className="campus-dashboard">
    <section className="campus-hero" aria-labelledby="dashboard-greeting">
      <div className="campus-hero-copy">
        <p className="campus-hero-eyebrow">GRANBY COLLEGES OF SCIENCE AND TECHNOLOGY</p>
        <h1 id="dashboard-greeting">{greeting}{name ? `, ${name}` : ''}.</h1>
        <p className="campus-hero-meta">{date} <span className="campus-hero-dot" aria-hidden="true" /> {viewLabel[view]} workspace</p>
      </div>
      <div className="campus-hero-actions">
        {second && <Link to={second.to} className="is-secondary">{second.icon}{second.label}</Link>}
        <Link to={action.to} className="is-primary">{action.icon}{action.label}<ArrowUpRight size={15} aria-hidden="true" /></Link>
      </div>
    </section>
    <div className="campus-metrics">{metrics}</div>
    <div className="campus-dashboard-content">{children}</div>
  </div>
}
