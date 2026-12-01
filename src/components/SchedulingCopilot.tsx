import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowCounterClockwise, ChatCircleText, X } from '@phosphor-icons/react'
import { AssistantChat } from './AssistantChat'
import { useMyBookings } from '../hooks/useData'

const KEY = 'ai-scheduling-open'
const readOpen = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }
const saveOpen = (v: boolean) => { try { localStorage.setItem(KEY, v ? '1' : '0') } catch { /* storage blocked */ } }

/**
 * A side launcher opens the shared booking chat on every page; the draft and confirmation stay inside the dock.
 * Every booking still uses the normal confirmation flow.
 */
export function SchedulingCopilot() {
  const { pathname } = useLocation()
  const bookingPage = pathname === '/book'
  const navigate = useNavigate()
  const [open, setOpen] = useState(readOpen)
  const panel = useRef<HTMLElement>(null)
  const launcher = useRef<HTMLButtonElement>(null)
  const mine = useMyBookings()
  // Most recent room the person actually used, from their own bookings only.
  const last = mine.data?.find((b) => b.status !== 'cancelled' && b.status !== 'declined')

  const toggle = (v: boolean) => { setOpen(v); saveOpen(v); if (!v) launcher.current?.focus() }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); toggle(!open) }
      else if (e.key === 'Escape' && open) toggle(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  useEffect(() => { if (open) panel.current?.querySelector('textarea')?.focus() }, [open])

  const again = last?.rooms?.name && <button type="button" className="copilot-again" onClick={() => { toggle(false); navigate(`/book?room=${last.room_id}`) }}>
    <ArrowCounterClockwise size={14} aria-hidden="true" />Book {last.rooms.name} again
  </button>

  return (
    <>
      <section ref={panel} hidden={!open} className="copilot-panel copilot-booking-panel" role="dialog" aria-modal="false" aria-labelledby="booking-assistant-title">
        <div className="copilot-body">
          <AssistantChat promptBox aboveInput={again || undefined} onToggleCollapsed={() => toggle(false)}
            onUseForm={() => { toggle(false); if (!bookingPage) navigate('/book') }} />
        </div>
      </section>
      <button ref={launcher} type="button" className="copilot-launcher" aria-expanded={open}
        aria-label={open ? 'Close Booking copilot' : 'Open Booking copilot (Ctrl+K)'} title="Booking copilot (Ctrl+K)" onClick={() => toggle(!open)}>
        {open ? <X size={22} weight="bold" /> : <ChatCircleText size={22} weight="bold" />}
      </button>
    </>
  )
}
