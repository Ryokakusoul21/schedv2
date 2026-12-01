import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowRight, CaretDown, CaretRight, CaretUp, ChatCircleText, PaperPlaneTilt, ShieldCheck, Sparkle, Translate, WarningCircle } from '@phosphor-icons/react'
import { useMutation } from '@tanstack/react-query'
import { manilaDate, manilaTime } from '../lib/format'
import { supabase } from '../lib/supabase'
import { fmtRange } from '../lib/format'
import type { BookingExtras, Focus } from './RoomTimeline'
import { askAssistant, type ResolvedQuery, type Turn } from '../hooks/useAssistant'
import { useFindRooms, type FindResult, type FoundRoom } from '../hooks/useBooking'
import { FunctionError } from '../lib/functions'
import { RoomResults } from './RoomResults'
import { BookConfirm } from './BookConfirm'
import { Button, Skeleton, cx } from './ui'

interface Msg { id: number; role: 'user' | 'assistant'; text: string; notes?: string[] }
const EXAMPLES = [
  'Lecture room for 40 students tomorrow at 8 AM',
  'Computer laboratory this Friday from 1 PM to 3 PM',
  'Kailangan ko ng room bukas ng 2 PM para sa 30 estudyante',
  'Room with a projector for a thesis defense next Monday at 10 AM',
]
const toWindow = (date: string, start: string, end: string) => ({ start: `${date}T${start}:00+08:00`, end: `${date}T${end}:00+08:00` })

interface Props {
  onUseForm: () => void
  onFocus?: (f: Omit<Focus, 'key'>) => void
  onReview?: (room: FoundRoom, w: { start: string; end: string }, extras: BookingExtras) => void
  guided?: boolean
  promptBox?: boolean
  collapsible?: boolean
  collapsed?: boolean
  onToggleCollapsed?: () => void
  initialText?: string
  onBookingPending?: (pending: boolean) => void
  aboveInput?: ReactNode
}

/** Keeps a conversational booking draft in sync with room availability and the shared confirmation flow. */
export function AssistantChat({ onUseForm, onFocus, onReview, guided = false, promptBox = false, collapsible = true, collapsed = false, onToggleCollapsed, initialText = '', onBookingPending, aboveInput }: Props) {
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [text, setText] = useState(initialText)
  const [query, setQuery] = useState<ResolvedQuery | null>(null)
  const [window_, setWindow] = useState<{ start: string; end: string } | null>(null)
  const [found, setFound] = useState<FindResult | null>(null)
  const [picked, setPicked] = useState<FoundRoom | null>(null)
  const [draftFrozen, setDraftFrozen] = useState(false)
  const [outage, setOutage] = useState(false)
  const [refining, setRefining] = useState(false)
  const next = useRef(1)
  const end = useRef<HTMLDivElement>(null)
  const resultsStep = useRef<HTMLElement>(null)
  const composer = useRef<HTMLTextAreaElement>(null)
  const find = useFindRooms(true)
  // Grow the box with the text so long requests wrap instead of scrolling.
  useEffect(() => {
    const el = composer.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`
  }, [text, collapsed])
  const extrasFor = (q: ResolvedQuery, suggestionId?: string): BookingExtras => ({ source: 'nlp', suggestionId, title: q.purpose ?? '', repeat: q.repeat, until: q.until, attendees: q.capacity ?? undefined })

  const say = (m: Omit<Msg, 'id'>) => setMsgs((x) => [...x, { ...m, id: next.current++ }])
  useEffect(() => { if (!guided) end.current?.scrollIntoView({ block: 'nearest' }) }, [guided, msgs, found, picked])
  useEffect(() => {
    if (!guided) return
    if (found && !picked && !refining) resultsStep.current?.querySelector('h2')?.focus()
    if (refining) composer.current?.focus()
  }, [guided, found, picked, refining])

  const search = (q: ResolvedQuery, w: { start: string; end: string }, summary = '', previous?: string) => {
    const previousRoomId = picked?.room_id
    setPicked(null); setDraftFrozen(false); setFound(null); setWindow(w); setRefining(false)
    find.mutate({ previous, start: w.start, end: w.end, capacity: q.capacity ?? undefined, equipment: q.equipment, accessible: q.accessible, building: q.building_id ?? undefined, roomType: q.room_type ?? undefined },
      { onSuccess: (r) => {
        setFound(r)
        const stillAvailable = previousRoomId && r.results.find(room => room.room_id === previousRoomId)
        if (stillAvailable) setPicked(stillAvailable)
        // Hand ranked rooms to the timeline when the request fits inside one day.
        if (onFocus && r.results.length && manilaDate(w.start) === manilaDate(w.end)) onFocus({
          date: manilaDate(w.start), start: manilaTime(w.start), end: manilaTime(w.end), summary: summary || 'Assistant search',
          ranked: r.results.map((x) => x.room_id),
          reasons: Object.fromEntries(r.results.map(x => [x.room_id, x.reasons])),
          extras: extrasFor(q, r.suggestion_id),
        })
      } })
  }
  const toTimeline = !!onFocus && !!found?.results.length && !!window_ && manilaDate(window_.start) === manilaDate(window_.end)

  const ask = useMutation({
    mutationFn: async (message: string) => {
      const reply = await askAssistant(message, msgs.map<Turn>(m => ({ role: m.role, text: m.text })))
      if (reply.type !== 'next_booking') return reply
      const { data, error } = await supabase.rpc('my_next_booking')
      if (error) throw error
      return { type: 'answer' as const, reply: data ? `${data.title} · ${data.room} · ${fmtRange(data.range)} · ${data.status}` : 'You have no upcoming bookings.' }
    },
    onSuccess: (r) => {
      setOutage(false)
      if (r.type === 'clarify') say({ role: 'assistant', text: r.question })
      else if (r.type === 'unsupported' || r.type === 'answer') { setDraftFrozen(false); say({ role: 'assistant', text: r.reply }) }
      else {
        setDraftFrozen(false)
        say({ role: 'assistant', text: `I’ll check ${r.summary}.`, notes: r.notes })
        setQuery(r.query)
        search(r.query, { start: r.query.start, end: r.query.end }, r.summary)
      }
    },
    onError: (e) => {
      setDraftFrozen(false)
      if (e instanceof FunctionError && e.code === 'ai_unavailable') setOutage(true)
      else say({ role: 'assistant', text: e instanceof FunctionError ? e.message : 'Something went wrong. Please try again, or use the form.' })
    },
  })

  const busy = ask.isPending || find.isPending

  const send = (e: FormEvent) => {
    e.preventDefault()
    const t = text.trim()
    if (!t || busy) return
    // Keep the current search and selected room visible until the copilot resolves the edit.
    if (picked) setDraftFrozen(true)
    say({ role: 'user', text: t }); setText('')
    ask.mutate(t)
  }

  const started = msgs.length > 0
  const intro = (!started || promptBox) && <div className="ai-intro">
    {!guided && <span className="ai-mark" aria-hidden="true">{promptBox ? <ChatCircleText size={17} weight="bold" /> : <Sparkle size={18} weight="fill" />}</span>}
    <div>
      {guided ? <p>Tell us when you need a room, how many people are coming, and any equipment you need.</p>
        : promptBox ? <><h2 id="booking-assistant-title">Booking copilot</h2><p>Find a room. Change details in chat.</p></>
        : <><h2>Book with the copilot</h2><p>Tell me when, how many people, and what the room needs.</p></>}
    </div>
    {promptBox && collapsible && <button type="button" className="ai-collapse" aria-expanded={!collapsed}
      aria-label={collapsed ? 'Expand booking copilot' : 'Collapse booking copilot'} onClick={onToggleCollapsed}>
      {collapsed ? <CaretUp size={18} aria-hidden="true" /> : <CaretDown size={18} aria-hidden="true" />}
    </button>}
  </div>
  const thread = started && <ol className="ai-thread" aria-label="Conversation" aria-live="polite">
    {(guided ? msgs.slice(-2) : msgs).map((m) => (
      <li key={m.id} className={cx('ai-msg', m.role === 'user' ? 'is-user' : 'is-bot')}>
        {m.role === 'assistant' && <span className="ai-avatar" aria-hidden="true">{promptBox ? <ChatCircleText size={12} weight="bold" /> : <Sparkle size={12} weight="fill" />}</span>}
        <div className="ai-bubble">
          {m.text}
          {m.notes?.map((n) => <div key={n} className="ai-note">{n}</div>)}
        </div>
      </li>
    ))}
    {ask.isPending && <li className="ai-msg is-bot"><span className="ai-avatar" aria-hidden="true">{promptBox ? <ChatCircleText size={12} weight="bold" /> : <Sparkle size={12} weight="fill" />}</span><div className="ai-bubble ai-typing" role="status" aria-label="Assistant is thinking"><span /><span /><span /></div></li>}
  </ol>
  const outagePanel = outage && <div role="alert" className="ai-alert">
    <WarningCircle size={18} className="shrink-0" aria-hidden="true" />
    <div>Assistant unavailable.</div>
    <button type="button" onClick={onUseForm}>Search by date and time</button>
  </div>
  const composerForm = <form onSubmit={send} className="ai-composer">
    <textarea ref={composer} aria-label="Describe or change your booking request" value={text} maxLength={500} rows={promptBox || collapsed ? 1 : guided || !started ? 2 : 1}
      onChange={(e) => setText(e.target.value)}
      onFocus={() => { if (collapsed) onToggleCollapsed?.() }}
      onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit() } }}
      placeholder={promptBox ? (started ? 'Change the time, room, or requirements…' : 'Describe what you need…') : started ? 'Change something, e.g. move it to 10 AM or add a projector…' : 'Describe the room, time, and group size you need…'} />
    <button type="submit" className="ai-send" aria-label={started ? 'Send booking change' : 'Search for rooms'} disabled={busy || !text.trim()}>{promptBox ? <ArrowRight size={19} weight="bold" /> : <PaperPlaneTilt size={18} weight="fill" />}</button>
  </form>
  const suggestions = !started && !guided && <div className={cx('ai-suggest', promptBox && 'ai-prompt-suggestions')}>
    <span className="ai-suggest-label">Try</span>
    {EXAMPLES.map((x) => <button key={x} type="button" onClick={() => { setText(x); composer.current?.focus() }}>{x}</button>)}
  </div>
  const foot = <div className="ai-foot">
    <span><Translate size={14} aria-hidden="true" />English, Filipino or Taglish</span>
    {!guided && <><span className="ai-foot-sep" aria-hidden="true" /><span><ShieldCheck size={14} aria-hidden="true" />Searches only. Nothing is booked until you confirm</span></>}
    {started && <button type="button" className="ai-reset" disabled={busy} onClick={() => { setMsgs([]); setQuery(null); setFound(null); setPicked(null); setDraftFrozen(false); setWindow(null); setText(initialText); setOutage(false); setRefining(false); find.reset(); composer.current?.focus() }}>Start over</button>}
  </div>
  const review = !onReview && picked && window_ && query && !draftFrozen ? (
    <>
      {promptBox && <div className="ai-draft-note" role="status"><strong>Booking draft</strong><span>Review below, or ask me to change the time, room requirements, or group size.</span></div>}
      <BookConfirm key={`${picked.room_id}:${window_.start}:${window_.end}:${query.capacity}:${query.purpose}:${query.repeat}:${query.until}`} roomId={picked.room_id} roomName={picked.name} building={picked.building} needsApproval={!picked.instant} start={window_.start} end={window_.end}
      suggestionId={found?.suggestion_id} attendees={query.capacity ?? undefined} source="nlp" initialTitle={query.purpose ?? ''} initialRepeat={query.repeat} initialUntil={query.until}
      onCancel={() => setPicked(null)} onPendingChange={onBookingPending} />
    </>
  ) : null
  const summary = msgs.filter(m => m.text.startsWith('I’ll check ')).at(-1)
  const retime = (date: string, start: string, end: string) => {
    if (!query) return
    say({ role: 'assistant', text: 'Checking that time instead.' })
    search(query, toWindow(date, start, end), summary?.text.slice('I’ll check '.length).replace(/\.$/, ''), found?.suggestion_id)
  }

  const refine = query && window_ && <div className="ai-suggest" aria-label="Refine results">
    {!query.accessible && <button type="button" onClick={() => { const q = { ...query, accessible: true }; setQuery(q); search(q, window_, 'Wheelchair accessible') }}>Wheelchair accessible</button>}
    {!query.equipment.includes('projector') && <button type="button" onClick={() => { const q = { ...query, equipment: [...query.equipment, 'projector'] }; setQuery(q); search(q, window_, 'With projector') }}>With projector</button>}
  </div>
  const resultsOutput = <>
    {find.isPending && <div className="space-y-2" role="status" aria-label="Finding rooms">{[0, 1].map((i) => <Skeleton key={i} className="h-20" />)}</div>}
    {find.isError && <p role="alert" className="ai-error">{(find.error as Error).message}</p>}
    {found && !picked && <p className="ai-result-note" role="status">{found.results.length ? 'Choose a room to review, or tell me what to change.' : 'No rooms match yet. Tell me what you can adjust.'}</p>}
    {picked && draftFrozen && <div className="ai-draft-note" role="status"><strong>Draft paused</strong><span>Resolve your latest message before confirming. The selected room has not been changed.</span></div>}
    {found && !picked && refine}
    {review}
    {onReview && found && window_ && (found.results.length ? (
      <ul className="ai-cards" aria-label="Free rooms">
        {found.results.slice(0, 5).map((r) => (
          <li key={r.room_id} className="ai-room">
            <div className="ai-room-main">
              <strong>{r.name}</strong>
              {!!r.reasons?.length && <span>{r.reasons.join(' · ')}</span>}
              <span>{r.building} · {r.capacity} seats</span>
              <span className={cx('ai-room-tag', r.instant ? 'is-instant' : 'is-approval')}>{r.instant ? 'Instant' : 'Needs approval'}</span>
            </div>
            <button type="button" onClick={() => query && onReview(r, window_, extrasFor(query, found.suggestion_id))}>Review<CaretRight size={14} weight="bold" aria-hidden="true" /></button>
          </li>
        ))}
      </ul>
    ) : <p className="ai-error" role="status">No free room for that time.<button type="button" className="ai-reset" onClick={onUseForm}>Open Find a room</button></p>)}
    {!guided && !onReview && found && !picked && window_ && !toTimeline && (
      <div className="ai-results">
      <RoomResults data={found} searched={window_} pageSize={promptBox ? 3 : undefined} onPick={(room) => {
        setPicked(room); setDraftFrozen(false)
        if (promptBox) say({ role: 'assistant', text: `${room.name} in ${room.building} is selected. Review the draft below, or tell me what you’d like changed.` })
      }} onRetime={retime} />
      </div>
    )}
    <div ref={end} />
  </>
  if (guided && review) return review
  if (guided && found && window_ && !refining) {
    return <section ref={resultsStep} className="ai-booking-step" aria-label="Room matches">
      {summary?.notes?.map(note => <p key={note} className="text-sm text-ink-soft">{note}</p>)}
      <RoomResults data={found} searched={window_} onPick={setPicked} onRetime={retime} pageSize={3} />
      {refine}
      <Button type="button" variant="ghost" onClick={() => setRefining(true)}>Refine search</Button>
    </section>
  }

  return (
    <div className={cx('ai', guided && 'ai-guided', promptBox && 'ai-prompt-box', collapsed && 'is-collapsed')}>
      {promptBox ? (
        <section className={cx('ai-card', started && 'is-started')} aria-label="Booking copilot">
          {intro}
          {aboveInput && !started && <div className="ai-above">{aboveInput}</div>}
          <div className="ai-prompt-content">
            {thread}
            {outagePanel}
            {suggestions}
            {resultsOutput}
            {foot}
          </div>
          {composerForm}
        </section>
      ) : (
        <>
          <section className={cx('ai-card', started && 'is-started')} aria-label="Room assistant">
            {intro}
            {thread}
            {outagePanel}
            {composerForm}
            {suggestions}
            {foot}
          </section>
          {resultsOutput}
        </>
      )}
    </div>
  )
}
