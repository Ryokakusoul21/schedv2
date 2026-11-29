import { useState } from 'react'
import { useParams, useSearchParams, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { DoorOpen, WarningCircle } from '@phosphor-icons/react'
import { supabase } from '../lib/supabase'
import { Button, Card, EmptyState, ErrorState, Skeleton, cx } from '../components/ui'
import { useView } from '../lib/view'
import { fmtTime } from '../lib/format'

interface Scan {
  room: { id: string; code: string; name: string; building: string; capacity: number }
  status: 'free' | 'class_soon' | 'in_use' | 'takeover' | 'unavailable'
  free_minutes: number
  busy_until: string | null
  needs_approval: boolean
  can_book: boolean
  own_booking_id: string | null
}

const label: Record<Scan['status'], { text: string; cls: string }> = {
  free: { text: 'Free now', cls: 'bg-success/10 text-success' },
  class_soon: { text: 'Class starting soon', cls: 'bg-accent-light text-warning' },
  in_use: { text: 'In use', cls: 'bg-danger/10 text-danger' },
  takeover: { text: 'Booked but unused — can be taken over', cls: 'bg-accent-light text-warning' },
  unavailable: { text: 'Unavailable', cls: 'bg-surface-muted text-ink-soft' },
}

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

  const q = useQuery({
    queryKey: ['scan', code],
    refetchInterval: 20_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('room_scan', { p_code: code })
      if (error) throw new Error(error.message)
      return data as Scan | null
    },
  })

  const walkIn = useMutation({
    mutationFn: async () => {
      const pos = await getPosition()
      const { data, error } = await supabase.functions.invoke('walk-in', { body: { code, token, minutes, ...pos } })
      if (error) {
        // Surface the server's message, not a generic transport error.
        const msg = await (error as { context?: Response }).context?.json?.().then((j: { error?: string }) => j.error).catch(() => undefined)
        throw new Error(msg ?? error.message)
      }
      return data
    },
    onSuccess: () => { qc.invalidateQueries(); nav('/bookings') },
  })

  if (q.isLoading) return <div className="workspace-page workspace-page--focused space-y-3"><Skeleton className="h-40" /><Skeleton className="h-14" /></div>
  if (q.isError) return <div className="workspace-page workspace-page--focused "><ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /></div>
  const s = q.data
  if (!s) return <div className="workspace-page workspace-page--focused"><Card><EmptyState icon={<WarningCircle size={24} />} title="Room not found" hint="This QR code may be invalid or revoked." /></Card></div>

  const canBook = s.can_book && (view === 'faculty' || view === 'dept_head')
  const bookable = canBook && (s.status === 'free' || s.status === 'class_soon' || s.status === 'takeover') && s.free_minutes >= 5
  const maxMin = Math.min(120, s.free_minutes)
  const options = [30, 60, 120].filter((m) => m <= maxMin)
  if (!options.includes(maxMin) && maxMin >= 5) options.push(maxMin)
  const chosen = Math.min(minutes, maxMin)

  return (
    <div className="workspace-page workspace-page--focused space-y-4">
      <Card className="space-y-3 p-5">
        <div className="flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-xl bg-primary/10 text-primary"><DoorOpen size={26} /></div>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold">{s.room.name}</h1>
            <div className="text-sm text-ink-soft">{s.room.building} · {s.room.capacity} seats</div>
          </div>
        </div>
        <div className={cx('rounded-xl px-3 py-2 text-sm font-semibold', label[s.status].cls)}>{label[s.status].text}</div>
        {s.busy_until && s.status === 'in_use' && <p className="text-sm text-ink-soft">Busy until {fmtTime(new Date(s.busy_until))}.</p>}
        {bookable && <p className="text-sm text-ink-soft">Up to {s.free_minutes} min available before the next booking.</p>}
      </Card>

      {canBook && s.own_booking_id ? (
        <>
          <p className="text-sm text-ink-soft">You have a booking here. Scanning checks you in.</p>
          <Button className="w-full" disabled={walkIn.isPending} onClick={() => walkIn.mutate()}>{walkIn.isPending ? 'Checking in…' : 'Check in'}</Button>
        </>
      ) : !canBook ? (
        <p className="rounded-xl bg-surface-muted p-3 text-sm text-ink-soft">Status only. Walk-in booking is available to faculty.</p>
      ) : bookable ? (
        <>
          {s.needs_approval && (
            <p className="rounded-xl bg-accent-light p-3 text-sm text-warning">
              This room belongs to another department. Your booking will be provisional (up to 2 hours) and the owning head can revoke it.
            </p>
          )}
          <div role="radiogroup" aria-label="Duration" className="grid grid-cols-3 gap-2">
            {options.map((m) => (
              <button key={m} role="radio" aria-checked={chosen === m} onClick={() => setMinutes(m)}
                className={cx('press min-h-12 rounded-xl border text-sm font-semibold', chosen === m ? 'border-primary bg-primary/10 text-primary' : 'border-line bg-surface')}>
                {m >= 60 && m % 60 === 0 ? `${m / 60} hr` : `${m} min`}
              </button>
            ))}
          </div>
          <Button className="w-full" disabled={walkIn.isPending} onClick={() => walkIn.mutate()}>{walkIn.isPending ? 'Booking…' : 'Start now'}</Button>
        </>
      ) : null}

      {walkIn.isError && <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-danger">{(walkIn.error as Error).message}</p>}
    </div>
  )
}
