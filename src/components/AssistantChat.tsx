import { useEffect, useRef, useState, type FormEvent } from 'react'
import { CaretRight, PaperPlaneTilt, ShieldCheck, Sparkle, Translate, WarningCircle } from '@phosphor-icons/react'
import { useMutation } from '@tanstack/react-query'
import { manilaDate, manilaTime } from '../lib/format'
import type { Focus } from './RoomTimeline'
import { askAssistant, type ResolvedQuery, type Turn } from '../hooks/useAssistant'
import { useFindRooms, type FindResult, type FoundRoom } from '../hooks/useBooking'
import { FunctionError } from '../lib/functions'
import { RoomResults } from './RoomResults'
import { BookConfirm } from './BookConfirm'
import { Button, Skeleton, cx } from './ui'

interface Msg { id: number; role: 'user' | 'assistant'; text: string; notes?: string[] }
const EXAMPLES = [
  'A room for 30 people tomorrow 2–4 PM with a projector',
  'Kailangan ko ng silid bukas ng umaga, mga 20 tao',
  'Every Wednesday 10am for 6 weeks, 15 people',
]
const toWindow = (date: string, start: string, end: string) => ({ start: `${date}T${start}:00+08:00`, end: `${date}T${end}:00+08:00` })

interface Props {
  onUseForm: () => void
  onFocus?: (f: Omit<Focus, 'key'>) => void
  onReview?: (room: FoundRoom, w: { start: string; end: string }) => void
  guided?: boolean
  initialText?: string
  onBookingPending?: (pending: boolean) => void
}

/** Turns a room request into an availability search and hands off to the shared booking confirmation. */
export function AssistantChat({ onUseForm, onFocus, onReview, guided = false, initialText = '', onBookingPending }: Props) {
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [text, setText] = useState(initialText)
  const [query, setQuery] = useState<ResolvedQuery | null>(null)
  const [window_, setWindow] = useState<{ start: string; end: string } | null>(null)
  const [found, setFound] = useState<FindResult | null>(null)
  const [picked, setPicked] = useState<FoundRoom | null>(null)
  const [outage, setOutage] = useState(false)
  const [refining, setRefining] = useState(false)
  const next = useRef(1)
  const end = useRef<HTMLDivElement>(null)
  const resultsStep = useRef<HTMLElement>(null)
  const composer = useRef<HTMLTextAreaElement>(null)
  const find = useFindRooms()

  const say = (m: Omit<Msg, 'id'>) => setMsgs((x) => [...x, { ...m, id: next.current++ }])
  useEffect(() => { if (!guided) end.current?.scrollIntoView({ block: 'nearest' }) }, [guided, msgs, found, picked])
  useEffect(() => {
    if (!guided) return
    if (found && !picked && !refining) resultsStep.current?.querySelector('h2')?.focus()
    if (refining) composer.current?.focus()
  }, [guided, found, picked, refining])

  const search = (q: ResolvedQuery, w: { start: string; end: string }, summary = '') => {
    setPicked(null); setFound(null); setWindow(w); setRefining(false)
    find.mutate({ start: w.start, end: w.end, capacity: q.capacity ?? undefined, equipment: q.equipment, accessible: q.accessible, building: q.building_id ?? undefined, roomType: q.room_type ?? undefined },
      { onSuccess: (r) => {
        setFound(r)
        // Hand ranked rooms to the timeline when the request fits inside one day.
        if (onFocus && r.results.length && manilaDate(w.start) === manilaDate(w.end)) onFocus({
          date: manilaDate(w.start), start: manilaTime(w.start), end: manilaTime(w.end), summary: summary || 'Assistant search',
          ranked: r.results.map((x) => x.room_id),
          extras: { source: 'nlp', title: q.purpose ?? '', repeat: q.repeat, until: q.until, attendees: q.capacity ?? undefined },
        })
      } })
  }
  const toTimeline = !!onFocus && !!found?.results.length && !!window_ && manilaDate(window_.start) === manilaDate(window_.end)

  const ask = useMutation({
    mutationFn: (message: string) => askAssistant(message, msgs.map<Turn>((m) => ({ role: m.role, text: m.text }))),
    onSuccess: (r) => {
      setOutage(false)
      if (r.type === 'clarify') say({ role: 'assistant', text: r.question })
      else if (r.type === 'unsupported') say({ role: 'assistant', text: r.reply })
      else {
        say({ role: 'assistant', text: `Looking for: ${r.summary}`, notes: r.notes })
        setQuery(r.query)
        search(r.query, { start: r.query.start, end: r.query.end }, r.summary)
      }
    },
    onError: (e) => {
      if (e instanceof FunctionError && e.code === 'ai_unavailable') setOutage(true)
      else say({ role: 'assistant', text: e instanceof FunctionError ? e.message : 'Something went wrong. Please try again, or use the form.' })
    },
  })

  const busy = ask.isPending || find.isPending

  const send = (e: FormEvent) => {
    e.preventDefault()
    const t = text.trim()
    if (!t || busy) return
    say({ role: 'user', text: t }); setText(''); setQuery(null); setFound(null); setPicked(null); setRefining(false); find.reset()
    ask.mutate(t)
  }

  const started = msgs.length > 0
  const review = !onReview && picked && window_ && query ? (
    <BookConfirm roomId={picked.room_id} roomName={picked.name} building={picked.building} needsApproval={!picked.instant} start={window_.start} end={window_.end}
      attendees={query.capacity ?? undefined} source="nlp" initialTitle={query.purpose ?? ''} initialRepeat={query.repeat} initialUntil={query.until}
      onCancel={() => setPicked(null)} onPendingChange={onBookingPending} />
  ) : null
  const summary = msgs.filter(m => m.text.startsWith('Looking for: ')).at(-1)
  const retime = (date: string, start: string, end: string) => {
    if (!query) return
    say({ role: 'assistant', text: 'Checking that time instead.' })
    search(query, toWindow(date, start, end), summary?.text.slice('Looking for: '.length))
  }

  if (guided && review) return review
  if (guided && found && window_ && !refining) {
    return <section ref={resultsStep} className="ai-booking-step" aria-label="Room matches">
      {summary?.notes?.map(note => <p key={note} className="text-sm text-ink-soft">{note}</p>)}
      <RoomResults data={found} searched={window_} onPick={setPicked} onRetime={retime} pageSize={3} />
      <Button type="button" variant="ghost" onClick={() => setRefining(true)}>Refine search</Button>
    </section>
  }

  return (
    <div className={cx('ai', guided && 'ai-guided')}>
      <section className={cx('ai-card', started && 'is-started')} aria-label="Room assistant">
        {!started && <div className="ai-intro">
          {!guided && <span className="ai-mark" aria-hidden="true"><Sparkle size={18} weight="fill" /></span>}
          <div>
            {guided ? <p>Tell us when you need a room, how many people are coming, and any equipment you need.</p> : <><h2>What room do you need?</h2><p>People, day, time and equipment.</p></>}
          </div>
        </div>}

        {started && <ol className="ai-thread" aria-label="Conversation" aria-live="polite">
          {(guided ? msgs.slice(-2) : msgs).map((m) => (
            <li key={m.id} className={cx('ai-msg', m.role === 'user' ? 'is-user' : 'is-bot')}>
              {m.role === 'assistant' && <span className="ai-avatar" aria-hidden="true"><Sparkle size={12} weight="fill" /></span>}
              <div className="ai-bubble">
                {m.text}
                {m.notes?.map((n) => <div key={n} className="ai-note">{n}</div>)}
              </div>
            </li>
          ))}
          {ask.isPending && <li className="ai-msg is-bot"><span className="ai-avatar" aria-hidden="true"><Sparkle size={12} weight="fill" /></span><div className="ai-bubble ai-typing" role="status" aria-label="Assistant is thinking"><span /><span /><span /></div></li>}
        </ol>}

        {outage && (
          <div role="alert" className="ai-alert">
            <WarningCircle size={18} className="shrink-0" aria-hidden="true" />
            <div>Assistant unavailable.</div>
            <button type="button" onClick={onUseForm}>Search by date and time</button>
          </div>
        )}

        <form onSubmit={send} className="ai-composer">
          <textarea ref={composer} aria-label="Describe the room you need" value={text} maxLength={500} rows={guided || !started ? 2 : 1}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit() } }}
            placeholder={started ? 'Reply or refine your request…' : 'For example: 25 people Friday 1–3 PM, with a projector'} />
          <button type="submit" className="ai-send" aria-label="Search" disabled={busy || !text.trim()}><PaperPlaneTilt size={18} weight="fill" /></button>
        </form>

        {!started && !guided && <div className="ai-suggest">
          <span className="ai-suggest-label">Try</span>
          {EXAMPLES.map((x) => <button key={x} type="button" onClick={() => setText(x)}>{x}</button>)}
        </div>}

        <div className="ai-foot">
          <span><Translate size={14} aria-hidden="true" />English, Filipino or Taglish</span>
          {!guided && <><span className="ai-foot-sep" aria-hidden="true" /><span><ShieldCheck size={14} aria-hidden="true" />Searches only. Nothing is booked until you confirm</span></>}
          {started && <button type="button" className="ai-reset" disabled={busy} onClick={() => { setMsgs([]); setQuery(null); setFound(null); setPicked(null); setWindow(null); setText(initialText); setOutage(false); setRefining(false); find.reset(); composer.current?.focus() }}>Start over</button>}
        </div>
      </section>

      {find.isPending && <div className="space-y-2" role="status" aria-label="Finding rooms">{[0, 1].map((i) => <Skeleton key={i} className="h-20" />)}</div>}
      {find.isError && <p role="alert" className="ai-error">{(find.error as Error).message}</p>}

      {review}
      {onReview && found && window_ && (found.results.length ? (
        <ul className="ai-cards" aria-label="Free rooms">
          {found.results.slice(0, 5).map((r) => (
            <li key={r.room_id} className="ai-room">
              <div className="ai-room-main">
                <strong>{r.name}</strong>
                <span>{r.building} · {r.capacity} seats</span>
                <span className={cx('ai-room-tag', r.instant ? 'is-instant' : 'is-approval')}>{r.instant ? 'Instant' : 'Needs approval'}</span>
              </div>
              <button type="button" onClick={() => onReview(r, window_)}>Review<CaretRight size={14} weight="bold" aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
      ) : <p className="ai-error" role="status">No free room for that time.<button type="button" className="ai-reset" onClick={onUseForm}>Open Find a room</button></p>)}
      {!guided && !onReview && found && !picked && window_ && !toTimeline && (
        <div className="ai-results">
          <RoomResults data={found} searched={window_} onPick={setPicked} onRetime={retime} />
        </div>
      )}
      <div ref={end} />
    </div>
  )
}
