import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Button, Card } from '../components/ui'
import { Field, FormError, inputCls } from '../components/form'
import { manilaDate } from '../lib/format'
import { supabase } from '../lib/supabase'
import { useVenues } from '../hooks/useVenues'
import { campuses, venueChoices } from '../lib/venues'

export default function VenueBooking() {
  const [params] = useSearchParams()
  const [campus, setCampus] = useState((params.get('campus') === 'Annex' ? 'Annex B' as const : campuses.find(c => c === params.get('campus'))) ?? campuses[0])
  const [venue, setVenue] = useState(venueChoices.find(v => v === params.get('venue')) ?? venueChoices[0])
  const [date, setDate] = useState(manilaDate(new Date().toISOString()))
  const [start, setStart] = useState(''), [end, setEnd] = useState('')
  const [title, setTitle] = useState('')
  const inventory = useVenues()
  const selected = inventory.data?.filter(v => v.campus === campus && (venue === 'Court and stage' || v.kind === venue)) ?? []
  const unavailable = selected.find(v => v.status !== 'Operational')
  const ready = selected.length === (venue === 'Court and stage' ? 2 : 1) && !unavailable && !inventory.error
  const cache = useQueryClient()
  const booking = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('reserve_venue', {
        p_campus: campus, p_venue: venue, p_title: title,
        p_start: date + 'T' + start + ':00+08:00', p_end: date + 'T' + end + ':00+08:00',
      })
      if (error) throw new Error(error.message)
    },
    onSuccess: () => Promise.all([cache.invalidateQueries({ queryKey: ['venue-bookings'] }), cache.invalidateQueries({ queryKey: ['venue-day'] })]),
  })
  const invalidRange = Boolean(start && end && start >= end)
  function submit(event: FormEvent) {
    event.preventDefault()
    if (ready && !invalidRange && !booking.isPending) booking.mutate()
  }
  return <div className="workspace-page workspace-page--form space-y-4">
    <h1>Book a court or stage</h1>
    <Card className="p-5">
      {booking.isSuccess ? <div className="space-y-3">
        <p role="status">{campus} {venue} booked.</p>
        <Link className="timetable-link" to="/bookings">View my bookings</Link>
        <Button variant="outline" onClick={() => { booking.reset(); setTitle(''); setStart(''); setEnd('') }}>Book another time</Button>
      </div> : <form onSubmit={submit} onChange={() => { if (booking.isError) booking.reset() }}>
        <fieldset disabled={booking.isPending} className="space-y-4">
          <Field label="Campus"><select aria-label="Campus" className={inputCls} value={campus} onChange={e => setCampus(campuses.find(c => c === e.target.value)!)}>{campuses.map(c => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Facility"><select aria-label="Facility" className={inputCls} value={venue} onChange={e => setVenue(venueChoices.find(v => v === e.target.value)!)}>{venueChoices.map(v => <option key={v} value={v}>{v === 'Court and stage' ? v : v + ' only'}</option>)}</select></Field>
          {selected.map(v => <Link key={v.id} className="block timetable-link" to={'/venues/' + v.id}>{v.campus} {v.kind} details and timetable</Link>)}
          {unavailable && <p role="status">{unavailable.campus} {unavailable.kind} is {unavailable.status.toLowerCase()}.</p>}
          {inventory.isError && <FormError error={inventory.error} />}
          <Field label="Event name"><input className={inputCls} value={title} required maxLength={160} onChange={e => setTitle(e.target.value)} /></Field>
          <Field label="Date"><input className={inputCls} type="date" required min={manilaDate(new Date().toISOString())} value={date} onChange={e => setDate(e.target.value)} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start time"><input className={inputCls} type="time" required value={start} onChange={e => setStart(e.target.value)} /></Field>
            <Field label="End time"><input className={inputCls} type="time" required value={end} onChange={e => setEnd(e.target.value)} /></Field>
          </div>
          {invalidRange && <p role="alert">End time must be after start time.</p>}
          <FormError error={booking.error} />
          <Button type="submit" disabled={!ready || invalidRange || !title.trim() || booking.isPending}>{booking.isPending ? 'Booking…' : 'Confirm booking'}</Button>
        </fieldset>
      </form>}
    </Card>
  </div>
}
