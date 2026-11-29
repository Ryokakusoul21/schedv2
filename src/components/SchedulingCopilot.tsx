import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowCounterClockwise, Sparkle, X } from '@phosphor-icons/react'
import { AssistantChat } from './AssistantChat'
import { useMyBookings } from '../hooks/useData'

const KEY = 'ai-scheduling-open'
const readOpen = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }
const saveOpen = (v: boolean) => { try { localStorage.setItem(KEY, v ? '1' : '0') } catch { /* storage blocked */ } }

/**
 * "AI Scheduling": a launcher in the lower corner that opens a docked, non-blocking chat panel.
 * It reuses AssistantChat, so it can only search; every booking still ends in the normal confirmation.
 * Hidden on the Book page, which already shows the same assistant inline.
 */
export function SchedulingCopilot() {
  const { pathname } = useLocation()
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

  if (pathname === '/book') return null

  return (
    <>
      {open && (
        <section ref={panel} className="copilot-panel" role="dialog" aria-modal="false" aria-labelledby="copilot-title">
          <header className="copilot-head">
            <span className="ai-mark" aria-hidden="true"><Sparkle size={16} weight="fill" /></span>
            <h2 id="copilot-title">AI Scheduling</h2>
            <button type="button" aria-label="Close AI Scheduling" onClick={() => toggle(false)}><X size={16} /></button>
          </header>
          <div className="copilot-body">
            {last?.rooms?.name && <button type="button" className="copilot-again" onClick={() => { toggle(false); navigate(`/book?room=${last.room_id}`) }}>
              <ArrowCounterClockwise size={14} aria-hidden="true" />Book {last.rooms.name} again
            </button>}
            <AssistantChat onUseForm={() => { toggle(false); navigate('/book') }}
              onReview={(r, w) => { toggle(false); navigate(`/book?${new URLSearchParams({ room: r.room_id, start: w.start, end: w.end })}`) }} />
          </div>
        </section>
      )}
      <button ref={launcher} type="button" className="copilot-launcher" aria-expanded={open}
        aria-label={open ? 'Close AI Scheduling' : 'Open AI Scheduling (Ctrl+K)'} title="AI Scheduling (Ctrl+K)" onClick={() => toggle(!open)}>
        {open ? <X size={22} weight="bold" /> : <Sparkle size={22} weight="fill" />}
      </button>
    </>
  )
}
