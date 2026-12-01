import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useNavigate } from 'react-router-dom'
import { CheckCircle, Clock } from '@phosphor-icons/react'
import { useBook, type SeriesResult } from '../hooks/useBooking'
import { Button, Card } from './ui'
import { Field, FormError, inputCls } from './form'
import { fmtDay, fmtRange, fmtTime, manilaDate } from '../lib/format'

interface Props {
  roomId: string
  building: string
  roomName: string
  needsApproval: boolean
  start: string // ISO
  end: string // ISO
  attendees?: number
  /** Which path found the room; recorded on the booking for the audit trail. */
  source?: 'form' | 'nlp'
  suggestionId?: string
  initialTitle?: string
  initialRepeat?: 'none' | 'daily' | 'weekly'
  initialUntil?: string | null
  onCancel?: () => void
  onPendingChange?: (pending: boolean) => void
}

const addDays = (d: string, n: number) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10) }

/** Confirmation summary shown before anything is saved. Handles one-off and repeating bookings. */
export function BookConfirm({ roomId, roomName, building, needsApproval, start, end, attendees, suggestionId, source = 'form', initialTitle = '', initialRepeat = 'none', initialUntil = null, onCancel, onPendingChange }: Props) {
  const nav = useNavigate()
  const book = useBook()
  const first = manilaDate(start)
  const [title, setTitle] = useState(initialTitle)
  const [repeat, setRepeat] = useState<'none' | 'daily' | 'weekly'>(initialRepeat)
  const [until, setUntil] = useState(initialUntil ?? addDays(first, 28))
  const [skip, setSkip] = useState(false)
  const [done, setDone] = useState<SeriesResult | { status: string } | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const fromResults = Boolean(onCancel)
  useEffect(() => {
    if (done || fromResults) heading.current?.focus()
  }, [done, roomId, fromResults])
  const series = done && 'booked' in done ? done : null
  const firstBooking = useQuery({
    queryKey: ['series-receipt', series?.first_booking_id], enabled: !!series,
    queryFn: async () => {
      const { data, error } = await supabase.from('bookings').select('needs_approval').eq('id', series!.first_booking_id).single()
      if (error) throw error
      return data.needs_approval as boolean
    },
  })
  const badUntil = repeat !== 'none' && until < first

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (badUntil || book.isPending) return
    onPendingChange?.(true)
    book.mutate(
      { room: roomId, start, end, title: title.trim(), attendees, repeat, until, skipConflicts: skip, source, suggestionId },
      { onSuccess: setDone, onSettled: () => onPendingChange?.(false) },
    )
  }

  if (done) {
    const pending = 'status' in done ? done.status === 'pending' : firstBooking.data
    return (
      <Card className="space-y-3 p-5">
        <div role="status" className="flex items-start gap-2">
          {pending ? <Clock size={24} className="shrink-0 text-warning" /> : <CheckCircle size={24} className="shrink-0 text-success" />}
          <h2 ref={heading} tabIndex={-1} className="text-lg font-semibold">{pending == null ? `Series saved for ${roomName}` : pending ? `Request sent for ${roomName}` : `${roomName} is booked`}</h2>
        </div>
        <p>{building}</p>
        <p className="text-sm">{series ? <>{repeat === 'weekly' ? 'Weekly' : 'Daily'} · {fmtDay(first)} – {fmtDay(until)} · {fmtTime(new Date(start))} – {fmtTime(new Date(end))}</> : fmtRange(`[${start},${end})`)}</p>
        {series && <p className="text-sm">{series.booked} {series.booked === 1 ? 'date' : 'dates'} {pending == null ? 'saved' : pending ? 'requested' : 'booked'}</p>}
        {pending && <p className="text-sm text-ink-soft">Sent to the room’s department for approval.</p>}
        {series && series.skipped.length > 0 && (
          <div className="rounded-lg bg-accent-light p-3 text-sm text-warning">
            <div className="font-semibold">Skipped dates</div>
            <ul>{series.skipped.map(s => <li key={s.date}>{fmtDay(s.date)} · Room already booked</li>)}</ul>
          </div>
        )}
        <Button className="w-full" onClick={() => nav('/bookings')}>View my bookings</Button>
      </Card>
    )
  }

  return (
    <Card className="space-y-3 p-4">
      <div>
        <div className="text-xs font-medium text-ink-soft">Confirm booking</div>
        <h2 ref={heading} tabIndex={-1} className="text-lg font-semibold">{roomName}</h2>
        <div className="text-sm text-ink-soft">{building}</div>
        <div className="text-sm text-ink-soft">{fmtRange(`[${start},${end})`)}</div>
      </div>
      {needsApproval && (
        <p className="rounded-xl bg-accent-light p-3 text-sm text-warning">
          This room belongs to another department. Submitting a request holds the time slot while that department reviews it.
        </p>
      )}
      <form onSubmit={submit} className="space-y-3">
        <Field label="Purpose"><input required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} /></Field>
        <Field label="Repeat">
          <select aria-label="Repeat" value={repeat} onChange={(e) => setRepeat(e.target.value as typeof repeat)} className={inputCls}>
            <option value="none">Does not repeat</option>
            <option value="daily">Every day</option>
            <option value="weekly">Every week on the same day</option>
          </select>
        </Field>
        {repeat !== 'none' && (
          <>
            <Field label="Repeat until" hint="Up to 100 dates.">
              <input type="date" required min={first} value={until} onChange={(e) => setUntil(e.target.value)} className={inputCls} />
            </Field>
            {badUntil && <p role="alert" className="text-sm text-danger">The end date must be on or after the first date.</p>}
            <label className="flex min-h-11 items-start gap-3 text-sm">
              <input type="checkbox" className="mt-0.5 h-5 w-5" checked={skip} onChange={(e) => setSkip(e.target.checked)} />
              <span><span className="font-medium">Skip dates that are already booked</span><br /><span className="text-ink-soft">Otherwise one conflict cancels the series.</span></span>
            </label>
          </>
        )}
        <FormError error={book.error} />
        <div className="flex gap-2">
          <Button type="submit" className="flex-1" disabled={book.isPending || badUntil}>
            {book.isPending ? 'Booking…' : needsApproval ? 'Send request' : repeat === 'none' ? 'Confirm booking' : 'Confirm all dates'}
          </Button>
          {onCancel && <Button type="button" variant="ghost" disabled={book.isPending} onClick={onCancel}>Back</Button>}
        </div>
      </form>
    </Card>
  )
}
