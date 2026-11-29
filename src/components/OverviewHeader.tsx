import { CalendarBlank } from '@phosphor-icons/react'

export function OverviewHeader({ title = 'Campus overview', description }: { title?: string; description: string }) {
  const date = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'Asia/Taipei' })
  return <header className="overview-heading"><div><h1>{title}</h1><p>{description}</p></div><div className="overview-context"><span><CalendarBlank size={16} aria-hidden="true" />{date}</span></div></header>
}
