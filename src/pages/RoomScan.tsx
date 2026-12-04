import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams, useSearchParams, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CaretDown, DoorOpen, Sparkle, Users, WarningCircle } from '@phosphor-icons/react'
import { supabase } from '../lib/supabase'
import { Button, Card, EmptyState, ErrorState, Skeleton, cx } from '../components/ui'
import { useView } from '../lib/view'
import { fmtDay, fmtTime, manilaDate } from '../lib/format'
import { RoomTimeline, type Slot } from '../components/RoomTimeline'
import { RoomToday, TimeAdjust } from '../components/RoomToday'
import type { Busy } from '../lib/roomDay'
import { BookConfirm } from '../components/BookConfirm'
import { useFindRooms, type FoundRoom } from '../hooks/useBooking'

interface Scan {
  room: { id: string; code: string; name: string; building: string; capacity: number }
  status: 'free' | 'class_soon' | 'in_use' | 'takeover' | 'unavailable'
  free_minutes: number
  busy_until: string | null
  needs_approval: boolean
  can_book: boolean
  own_booking_id: string | null
}
interface RoomMeta { building_id: string; room_type: string; equipment: string[]; accessible: boolean }
interface RecommendationWindow { start: string; end: string; reason: string }
interface ConfirmChoice { room: FoundRoom | Scan['room']; start: string; end: string; needsApproval: boolean; suggestionId?: string; source?: 'nlp' }

const label: Record<Scan['status'], { text: string; cls: string }> = {
  free: { text: 'Free now', cls: 'bg-success/10 text-success' },
  class_soon: { text: 'Class starting soon', cls: 'bg-accent-light text-warning' },
  in_use: { text: 'In use', cls: 'bg-danger/10 text-danger' },
  takeover: { text: 'Booked but unused — can be taken over', cls: 'bg-accent-light text-warning' },
  unavailable: { text: 'Unavailable', cls: 'bg-surface-muted text-ink-soft' },
}
const duration = (m: number) => m >= 60 && m % 60 === 0 ? `${m / 60} ${m === 60 ? 'hour' : 'hours'}` : `${m} minutes`
const toIso = (date: string, time: string) => `${date}T${time}:00+08:00`

/** Presence proof for the server: browser location (accuracy is checked server-side). School Wi-Fi is checked by IP. */
function getPosition(): Promise<{ lat?: number; lng?: number; accuracy?: number }> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve({})
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      () => resolve({}),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 },
    )
  })
}

export default function RoomScan() {
  const { code = '' } = useParams()
  const [params] = useSearchParams()
  const { view } = useView()
  const token = params.get('t')
  const nav = useNavigate()
  const qc = useQueryClient()
  const [minutes, setMinutes] = useState(60)
  const [choice, setChoice] = useState<'now' | 'later'>('now')
  const [timelineOpen, setTimelineOpen] = useState(false)
  const [date, setDate] = useState(() => manilaDate(new Date().toISOString()))
  const [timelineView, setTimelineView] = useState<'day' | 'week'>('day')
  const [confirm, setConfirm] = useState<ConfirmChoice | null>(null)
  const [recommendationWindow, setRecommendationWindow] = useState<RecommendationWindow | null>(null)
  const automaticRequest = useRef('')
  const confirmRef = useRef<HTMLDivElement>(null)
  const alternatives = useFindRooms(true)

  const q = useQuery({
    queryKey: ['scan', code],
    refetchInterval: 20_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('room_scan', { p_code: code })
      if (error) throw new Error(error.message)
      return data as Scan | null
    },
  })
  const s = q.data
  const canBook = !!s?.can_book && (view === 'faculty' || view === 'dept_head')
  const roomMeta = useQuery({
    queryKey: ['scan-room-meta', s?.room.id], enabled: canBook && !!s?.room.id,
    queryFn: async () => {
      const { data, error } = await supabase.from('rooms').select('building_id,room_type,equipment,accessible').eq('id', s!.room.id).single()
      if (error) throw error
      return data as RoomMeta
    },
  })

  const walkIn = useMutation({
    mutationFn: async () => {
      const pos = await getPosition()
      const { data, error } = await supabase.functions.invoke('walk-in', { body: { code, token, minutes, ...pos } })
      if (error) {
        const msg = await (error as { context?: Response }).context?.json?.().then((j: { error?: string }) => j.error).catch(() => undefined)
        throw new Error(msg ?? error.message)
      }
      return data
    },
    onSuccess: () => { qc.invalidateQueries(); nav('/bookings') },
  })

  const requestAlternatives = useCallback((start: string, end: string, reason: string) => {
    if (!s || !roomMeta.data) return
    setRecommendationWindow({ start, end, reason })
    alternatives.reset()
    alternatives.mutate({ start, end, capacity: s.room.capacity, equipment: roomMeta.data.equipment, accessible: roomMeta.data.accessible, building: roomMeta.data.building_id, roomType: roomMeta.data.room_type })
  }, [s, roomMeta.data, alternatives.mutate, alternatives.reset])

  const maxMin = Math.min(120, s?.free_minutes ?? 0)
  const options = [30, 60, 120]
  if (!options.includes(maxMin) && maxMin >= 5 && maxMin < 120) options.push(maxMin)
  options.sort((a, b) => a - b)
  const chosen = Math.min(minutes, maxMin)
  const bookable = canBook && !!s && (s.status === 'free' || s.status === 'class_soon' || s.status === 'takeover') && s.free_minutes >= 5
  const needsRecommendation = canBook && !!s && !s.own_booking_id && !bookable && (s.status === 'in_use' || s.status === 'unavailable' || s.free_minutes < 5)

  useEffect(() => {
    if (!needsRecommendation || !s || !roomMeta.data) return
    const key = `${s.room.id}:${s.status}:${s.busy_until ?? ''}:${minutes}`
    if (automaticRequest.current === key) return
    automaticRequest.current = key
    const start = new Date(Math.ceil((Date.now() + 5 * 60_000) / 60_000) * 60_000).toISOString()
    const end = new Date(Date.parse(start) + minutes * 60_000).toISOString()
    requestAlternatives(start, end, 'This room is occupied or unavailable. Alternatives start in 5 minutes.')
  }, [needsRecommendation, s?.room.id, s?.status, s?.busy_until, minutes, roomMeta.data, requestAlternatives])

  const walkInStart = () => walkIn.mutate()
  const pickLater = (slot: Slot) => {
    setChoice('later'); setTimelineOpen(false)
    setTimeout(() => confirmRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
    setConfirm({ room: s!.room, start: toIso(slot.date, slot.start), end: toIso(slot.date, slot.end), needsApproval: slot.needsApproval })
  }
  const inspectBusy = (block: Busy) => {
    const earliest = Math.ceil((Date.now() + 5 * 60_000) / 60_000) * 60_000
    if (Date.parse(block.ends) <= Date.now()) return
    setChoice('later')
    const start = new Date(Math.max(Date.parse(block.starts), earliest)).toISOString()
    if (Date.parse(start) >= Date.parse(block.ends)) {
      setRecommendationWindow({ start: block.starts, end: block.ends, reason: 'This busy interval ends too soon to book an alternative. Choose a free time on the timeline.' })
      alternatives.reset()
      return
    }
    requestAlternatives(start, block.ends, `${block.kind === 'class' ? 'A class' : block.kind === 'event' ? 'An event' : 'A booking'} blocks this time.`)
  }

  if (q.isLoading) return <div className="workspace-page workspace-page--focused space-y-3"><Skeleton className="h-40" /><Skeleton className="h-14" /></div>
  if (q.isError) return <div className="workspace-page workspace-page--focused"><ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /></div>
  if (!s) return <div className="workspace-page workspace-page--focused"><Card><EmptyState icon={<WarningCircle size={24} />} title="Room not found" hint="This QR code may be invalid or revoked." /></Card></div>

  return (
    <div className="workspace-page workspace-page--form space-y-3 pb-6">
      <div className="grid gap-3 lg:grid-cols-2 lg:items-start">
        <Card className="space-y-4 p-5">
          <div className="flex items-start gap-3">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><DoorOpen size={26} /></div>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-xl font-bold">{s.room.name}</h1>
              <div className="mt-1 flex flex-wrap gap-1.5 text-xs text-ink-soft"><span className="rounded-full bg-surface-muted px-2 py-0.5">{s.room.building}</span><span className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5"><Users size={12} />{s.room.capacity} seats</span>{canBook && s.needs_approval && <span className="rounded-full bg-accent-light px-2 py-0.5 text-warning" title="The owning head can revoke a provisional walk-in">Provisional</span>}</div>
            </div>
          </div>
          <div className={cx('flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-semibold', label[s.status].cls)}>
            <span className="inline-flex items-center gap-2"><i className="h-2 w-2 rounded-full bg-current" />{label[s.status].text}</span>
            {s.busy_until && s.status === 'in_use' && <span className="text-xs font-medium">Until {fmtTime(new Date(s.busy_until))}</span>}
            {bookable && <span className="text-xs font-medium">{duration(s.free_minutes)} left</span>}
          </div>
          {canBook && s.own_booking_id ? (
            <div className="space-y-3"><p className="text-sm text-ink-soft">You have a booking here. Scanning checks you in.</p>
              <Button className="w-full" disabled={walkIn.isPending} onClick={walkInStart}>{walkIn.isPending ? 'Checking in…' : 'Check in'}</Button></div>
          ) : !canBook ? <p className="text-sm text-ink-soft">Status only. Walk-in booking is available to faculty.</p> : (
            <>
              {choice === 'now' && bookable && <div className="space-y-3">
                <div role="radiogroup" aria-label="Walk-in duration" className="grid grid-cols-3 gap-2">
                  {options.map((m) => <button key={m} role="radio" aria-checked={chosen === m} disabled={m > maxMin} title={m > maxMin ? `Only ${duration(maxMin)} free` : undefined} onClick={() => setMinutes(m)}
                    className={cx('press min-h-12 rounded-xl border text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40', chosen === m ? 'border-primary bg-primary/10 text-primary' : 'border-line bg-surface')}>
                    {duration(m)}
                  </button>)}
                </div>
                <Button className="sticky bottom-3 z-10 w-full" disabled={walkIn.isPending} onClick={walkInStart}>{walkIn.isPending ? 'Booking…' : `Start now · ${duration(chosen)}`}</Button>
              </div>}
              {choice === 'now' && !bookable && <p className="text-sm text-ink-soft">Not bookable now. Checking alternatives.</p>}
              <button type="button" className="mx-auto block text-sm font-semibold text-primary" onClick={() => { const later = choice === 'now'; setChoice(later ? 'later' : 'now'); setTimelineOpen(later) }}>{choice === 'now' ? 'Book for later' : 'Start now instead'}</button>
              {walkIn.isError && <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-danger">{(walkIn.error as Error).message}</p>}
            </>
          )}
        </Card>
        {canBook && <Card className="p-5"><h2 className="mb-1 font-semibold">Today</h2><RoomToday roomId={s.room.id} needsApproval={s.needs_approval} onPick={pickLater} /></Card>}
      </div>

      {canBook && confirm && <div ref={confirmRef} className="scroll-mt-20 space-y-3">{!('room_id' in confirm.room) && <TimeAdjust roomId={s.room.id} start={confirm.start} end={confirm.end} onChange={(start, end) => setConfirm(c => c && { ...c, start, end })} />}<BookConfirm key={'room_id' in confirm.room ? confirm.room.room_id : confirm.room.id} roomId={'room_id' in confirm.room ? confirm.room.room_id : confirm.room.id}
        roomName={'room_id' in confirm.room ? confirm.room.name : confirm.room.name} building={'room_id' in confirm.room ? confirm.room.building : s.room.building}
        needsApproval={confirm.needsApproval} start={confirm.start} end={confirm.end} suggestionId={confirm.suggestionId} source={confirm.source}
        onCancel={() => setConfirm(null)} /></div>}

      {canBook && <section className="space-y-3" aria-label="Room timeline">
        <button type="button" aria-expanded={timelineOpen} onClick={() => setTimelineOpen(open => !open)} className="flex w-full items-center justify-between gap-2"><h2 className="font-semibold">Full timeline</h2><CaretDown size={16} className={cx('text-ink-soft transition-transform', timelineOpen && 'rotate-180')} /></button>
        {timelineOpen && <RoomTimeline onPick={pickLater} scope={{ date, start: '', end: '', roomIds: new Set([s.room.id]), view: timelineView,
          onViewChange: setTimelineView, onDateChange: setDate, onInspect: () => {}, onInspectBlock: inspectBusy }} />}
      </section>}

      {canBook && recommendationWindow && <Card className="space-y-3 p-4" aria-label="Room recommendations">
        <div className="flex items-start gap-2"><Sparkle size={18} className="mt-0.5 shrink-0 text-primary" /><div><h2 className="font-semibold">Recommended rooms</h2><p className="text-sm text-ink-soft">{recommendationWindow.reason} Ranked by availability, room type, capacity, and proximity.</p><p className="mt-1 text-xs text-ink-soft">{fmtDay(manilaDate(recommendationWindow.start))} · {fmtTime(new Date(recommendationWindow.start))} – {fmtTime(new Date(recommendationWindow.end))}</p></div></div>
        {roomMeta.isLoading || alternatives.isPending ? <Skeleton className="h-20" /> : roomMeta.isError ? <ErrorState message={(roomMeta.error as Error).message} onRetry={() => roomMeta.refetch()} />
          : alternatives.isError ? <div><ErrorState message={(alternatives.error as Error).message} onRetry={() => requestAlternatives(recommendationWindow.start, recommendationWindow.end, recommendationWindow.reason)} /></div>
          : alternatives.data?.results.length ? <div className="space-y-2">{alternatives.data.results.slice(0, 4).map(room => <div key={room.room_id} className="flex items-center justify-between gap-3 rounded-lg border border-line p-3">
            <div className="min-w-0"><strong className="block truncate">{room.name}</strong><span className="text-xs text-ink-soft">{room.building} · {room.capacity} seats · {room.instant ? 'Instant' : 'Needs approval'}</span><p className="text-xs text-ink-soft">{room.reasons.slice(0, 2).join(' · ')}</p></div>
            <Button className="shrink-0" onClick={() => setConfirm({ room, start: recommendationWindow.start, end: recommendationWindow.end, needsApproval: !room.instant, suggestionId: alternatives.data?.suggestion_id, source: 'nlp' })}>Choose</Button>
          </div>)}</div>
          : <p className="rounded-lg bg-surface-muted p-3 text-sm text-ink-soft">No suitable rooms are free for this time. Choose another time on the timeline.</p>}
      </Card>}

    </div>
  )
}
