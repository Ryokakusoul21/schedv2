import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { VenueQrDialog } from '../components/VenueQr'
import { CourtBasketball, MicrophoneStage, QrCode } from '@phosphor-icons/react'
import { useView } from '../lib/view'
import { fmtTime, manilaDate } from '../lib/format'
import { detailKeys, detailLabels, useVenueDay, useVenues, type Venue } from '../hooks/useVenues'
import { VenueEditor } from '../components/VenueEditor'
import { Button, Card, ErrorState, Skeleton } from '../components/ui'
import { Field, inputCls } from '../components/form'

function DayTimetable({ venue, campusVenues }: { venue: Venue; campusVenues: Venue[] }) {
  const [date, setDate] = useState(manilaDate(new Date().toISOString()))
  const section = useRef<HTMLElement>(null)
  useEffect(() => {
    if (location.hash === '#timetable') section.current?.scrollIntoView({ block: 'start' })
  }, [venue.id])
  const day = useVenueDay(venue.campus, date)
  const start = Date.parse(date + 'T00:00:00+08:00')
  const end = start + 86400000
  const blocks = (day.data ?? []).map(b => ({ kind: b.venue, start: Date.parse(b.starts_at), end: Date.parse(b.ends_at) }))
  const points = [...new Set([start, end, ...blocks.flatMap(b => [b.start, b.end])])].sort((a,b) => a-b)
  return <section ref={section} id="timetable" className="scroll-mt-20"><Card className="space-y-3 p-4">
    <div className="flex flex-wrap items-end justify-between gap-3"><h2 className="text-lg font-semibold">{venue.campus} timetable</h2>
      <Field label="Date (Manila time)"><input className={inputCls} type="date" required value={date} onChange={e => setDate(e.target.value)} /></Field></div>
    {!date ? <p>Select a date.</p> : day.isError ? <ErrorState message={day.error.message} onRetry={() => day.refetch()} /> : day.isLoading ? <Skeleton className="h-24" /> :
    <table className="venue-day"><thead><tr><th scope="col">Time</th>{campusVenues.map(v => <th key={v.id} scope="col" className={v.id === venue.id ? 'venue-selected' : ''}>{v.kind}</th>)}</tr></thead>
      <tbody>{points.slice(0,-1).map((t,i) => <tr key={t}><th scope="row">{fmtTime(new Date(t))} – {points[i+1] === end ? 'midnight' : fmtTime(new Date(points[i+1]))}</th>
        {campusVenues.map(v => {
          const booked = blocks.some(b => (b.kind === v.kind || b.kind === 'Court and stage') && b.start <= t && b.end > t)
          return <td key={v.id} className={v.id === venue.id ? 'venue-selected' : ''}>
            {booked ? 'Reserved' : v.status === 'Operational' ? 'Unreserved' : v.status}
          </td>
        })}</tr>)}</tbody>
    </table>}
  </Card></section>
}

export default function VenueDetail() {
  const { id } = useParams()
  const venues = useVenues()
  const { view } = useView()
  const [params, setParams] = useSearchParams()
  const [editing, setEditing] = useState(false)
  const closeEditor = useCallback(() => setEditing(false), [])
  const closeQr = useCallback(() => setParams({}, { replace: true }), [setParams])
  if (venues.isLoading) return <Skeleton className="h-48" />
  if (venues.isError) return <ErrorState message={venues.error.message} onRetry={() => venues.refetch()} />
  const venue = venues.data?.find(v => v.id === id)
  if (!venue) return <p className="p-4">Venue not found.</p>
  const name = venue.campus + ' ' + venue.kind
  const Icon = venue.kind === 'Court' ? CourtBasketball : MicrophoneStage
  const details = (keys: (keyof typeof detailLabels)[]) => keys.filter(k => venue[k]).map(k => <div key={k}><dt className="font-semibold">{detailLabels[k]}</dt><dd className="whitespace-pre-line break-words">{venue[k]}</dd></div>)
  const more = details(detailKeys.filter(k => k !== 'location' && k !== 'capacity'))
  return <main className="workspace-page space-y-4">
    {view === 'registrar' && <Link className="timetable-link" to="/buildings">Campus Facilities</Link>}
    <Card className="flex flex-wrap items-start gap-5 p-5">
      {venue.photo ? <img src={venue.photo} alt={name} className="max-h-56 max-w-full rounded-lg object-contain" /> : <Icon size={42} aria-hidden="true" />}
      <div className="min-w-0 flex-1 space-y-3"><h1>{name}</h1><p className="font-semibold">{venue.status}</p>
        <dl className="space-y-2">{details(['location','capacity'])}</dl>
        <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => setParams({ qr: '1' })}><QrCode size={18} />Show QR code</Button>
          {view === 'registrar' && <Button onClick={() => setEditing(true)}>Edit venue details</Button>}
          {(view === 'faculty' || view === 'dept_head') && venue.status === 'Operational' && <Link className="directory-open" to={'/book/venue?' + new URLSearchParams({ campus: venue.campus, venue: venue.kind })}>Book this venue</Link>}
        </div>
      </div>
    </Card>
    <DayTimetable venue={venue} campusVenues={venues.data!.filter(v => v.campus === venue.campus)} />
    {more.length > 0 && <Card className="space-y-3 p-5"><h2 className="text-lg font-semibold">Venue details</h2><dl className="grid gap-4 sm:grid-cols-2">{more}</dl></Card>}
    {editing && view === 'registrar' && <VenueEditor venue={venue} close={closeEditor} />}
    {params.get('qr') === '1' && <VenueQrDialog venue={venue} close={closeQr} />}
  </main>
}
