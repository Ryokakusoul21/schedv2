import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useRoomsNow } from '../hooks/useData'
import { useVenues } from '../hooks/useVenues'
import { useBuildings, useFloors, usePublishedFloorPlans, useRoomList } from '../hooks/useStaffData'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { buildingStatusLabel, typeLabel } from '../lib/campus'
import { fmtTime, manilaDate, manilaTime } from '../lib/format'
import { BookConfirm } from '../components/BookConfirm'
import { Dialog } from '../components/Dialog'
import { Field, inputCls } from '../components/form'

type Scene = 'ok' | 'busy' | 'maint' | 'closed'
// Asia/Manila is UTC+8 with no DST, so a fixed offset is exact.
const toIso = (date: string, time: string) => `${date}T${time}:00+08:00`
/** Next half hour for one hour; at midnight start the next day's first slot. */
function defaultWindow() {
  const half = 30 * 60 * 1000
  let from = new Date(Math.ceil(Date.now() / half) * half)
  let to = new Date(from.getTime() + 2 * half)
  if (manilaDate(from.toISOString()) !== manilaDate(to.toISOString())) { from = new Date(toIso(manilaDate(to.toISOString()), '00:00')); to = new Date(from.getTime() + 2 * half) }
  return { date: manilaDate(from.toISOString()), start: manilaTime(from.toISOString()), end: manilaTime(to.toISOString()) }
}
const hours = (t: string) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` }

/** 3D campus view: the scene lives in /campus-3d.html and is fed live campus, building, floor and room data. ?mode=find or ?mode=fac opens its drawer. */
export default function Campus3D() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const mode = params.get('mode') === 'fac' ? 'fac' : 'find'
  const frame = useRef<HTMLIFrameElement>(null)
  const [ready, setReady] = useState(0)
  const [bookId, setBookId] = useState('')
  const [when, setWhen] = useState(defaultWindow)
  const [saving, setSaving] = useState(false)
  // On wide screens the scene fills everything under the top bar, to the bottom edge, with no empty strip.
  const [fill, setFill] = useState<number | undefined>()
  useLayoutEffect(() => {
    const size = () => {
      const el = frame.current
      setFill(el && matchMedia('(min-width: 1024px)').matches ? Math.max(520, Math.round(innerHeight - (el.getBoundingClientRect().top + scrollY))) : undefined)
    }
    size(); addEventListener('resize', size)
    return () => removeEventListener('resize', size)
  }, [])
  const buildings = useBuildings(), floors = useFloors(), rooms = useRoomList(), now = useRoomsNow(), venues = useVenues(), plans = usePublishedFloorPlans()
  const signedAssets = useQuery({
    queryKey: ['campus-3d-assets', rooms.data?.map(r => r.reference_photo_path).filter(Boolean).sort().join('|'), plans.data?.map(p => p.source_image_path).filter(Boolean).sort().join('|')],
    enabled: !!rooms.data && !!plans.data,
    queryFn: async () => {
      const photoPaths = [...new Set((rooms.data ?? []).map(r => r.reference_photo_path).filter((p): p is string => !!p))]
      const planPaths = [...new Set((plans.data ?? []).map(p => p.source_image_path).filter((p): p is string => !!p))]
      const [photos, images] = await Promise.all([
        photoPaths.length ? supabase.storage.from('room-reference').createSignedUrls(photoPaths, 3600) : Promise.resolve({ data: [], error: null }),
        planPaths.length ? supabase.storage.from('floor-plans').createSignedUrls(planPaths, 3600) : Promise.resolve({ data: [], error: null }),
      ])
      if (photos.error) throw photos.error
      if (images.error) throw images.error
      return { photos: new Map((photos.data ?? []).filter(x => x.path && x.signedUrl).map(x => [x.path!, x.signedUrl!])), images: new Map((images.data ?? []).filter(x => x.path && x.signedUrl).map(x => [x.path!, x.signedUrl!])) }
    },
  })

  const campuses = useMemo(() => {
    if (!buildings.data || !floors.data || !rooms.data) return null
    const live = new Map((now.data ?? []).map(r => [r.room_id, r]))
    const byCampus = new Map<string, { buildings: unknown[]; venues: unknown[] }>()
    const slot = (k: string) => { if (!byCampus.has(k)) byCampus.set(k, { buildings: [], venues: [] }); return byCampus.get(k)! }
    for (const b of buildings.data.filter(x => x.active)) {
      const fl = floors.data.filter(f => f.building_id === b.id).map(f => {
        const plan = plans.data?.find(p => p.floor_id === f.id)
        return ({
        id: f.id, name: f.name,
        layout: plan?.layout ?? [], sourceImageUrl: plan?.source_image_path ? signedAssets.data?.images.get(plan.source_image_path) ?? '' : '',
        scaleX: plan?.scale_x_m_per_unit ?? null, scaleY: plan?.scale_y_m_per_unit ?? null,
        rooms: rooms.data.filter(r => r.floor_id === f.id && r.active).map(r => {
          const l = live.get(r.id)
          const s: Scene = b.status === 'closed' || r.status === 'unavailable' || l?.status === 'unavailable' ? 'closed'
            : r.status === 'maintenance' || r.under_maintenance ? 'maint'
            : l?.status === 'occupied' ? 'busy' : 'ok'
          return [r.code, typeLabel(r.room_type), s, r.name, r.capacity, l?.free_until ? fmtTime(new Date(l.free_until)) : '', r.id, l?.status === 'needs_approval', r.reference_photo_path ? signedAssets.data?.photos.get(r.reference_photo_path) ?? '' : '']
        }),
      })})
      const key = b.campus?.trim() || 'Main campus'
      const item = { id: b.id, n: b.name, f: fl, widthM: b.width_m ?? (Math.max(0, ...fl.map(f => (f.scaleX ?? 0) * 1000)) || null), lengthM: b.length_m ?? (Math.max(0, ...fl.map(f => (f.scaleY ?? 0) * 600)) || null), hours: `${hours(b.opens_at)} to ${hours(b.closes_at)}`, bstatus: b.status === 'operational' ? '' : buildingStatusLabel(b.status) }
      slot(key).buildings.push(item)
    }
    for (const v of venues.data ?? []) slot(v.campus.trim() || 'Main campus').venues.push({ id: v.id, kind: v.kind, name: `${v.campus} ${v.kind}`, status: v.status, s: v.status === 'Operational' ? 'ok' : v.status === 'Under maintenance' ? 'maint' : 'closed', capacity: v.capacity, dimensions: v.dimensions })
    const main = (n: string) => /granby main/i.test(n) ? 0 : 1   // Granby Main always opens first
    return [...byCampus].map(([name, c]) => ({ name, ...c })).sort((a, b) => main(a.name) - main(b.name) || a.name.localeCompare(b.name))
  }, [buildings.data, floors.data, rooms.data, now.data, venues.data, plans.data, signedAssets.data])

  useEffect(() => {
    const h = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow) return
      if (e.data?.type === 'campus-ready') setReady(n => n + 1)
      else if (e.data?.type === 'campus-back') navigate(-1)
      else if (e.data?.type === 'campus-book' && typeof e.data.roomId === 'string') { setWhen(defaultWindow()); setBookId(e.data.roomId) }
    }
    addEventListener('message', h)
    return () => removeEventListener('message', h)
  }, [navigate])

  const failed = buildings.isError || floors.isError || rooms.isError
  useEffect(() => {
    const w = frame.current?.contentWindow
    if (!ready || !w) return
    if (campuses) w.postMessage({ type: 'campus-data', campuses }, location.origin)
    else w.postMessage({ type: 'campus-state', text: failed ? 'Could not load campus data.' : 'Loading campus...' }, location.origin)
  }, [ready, campuses, failed])

  const room = rooms.data?.find(r => r.id === bookId)
  const building = buildings.data?.find(b => b.id === room?.building_id)
  const needsApproval = now.data?.find(r => r.room_id === bookId)?.status === 'needs_approval'
  const invalid = !when.date || !when.start || !when.end || when.end <= when.start
  const closeBook = useCallback(() => { if (!saving) setBookId('') }, [saving])
  const set = (k: 'date' | 'start' | 'end') => (e: { target: { value: string } }) => setWhen(w => ({ ...w, [k]: e.target.value }))

  return <>
    <iframe ref={frame} key={mode} title="3D campus view" src={`/campus-3d.html?mode=${mode}`}
      style={fill ? { height: fill } : undefined}
      className="block h-[calc(100dvh-9rem)] min-h-[520px] w-full rounded-xl border border-line bg-surface lg:-mb-8" />
    {room && building && <Dialog title="Reserve a room" onClose={closeBook} closeDisabled={saving}>
      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-2">
          <Field label="Date"><input required type="date" value={when.date} onChange={set('date')} className={inputCls} /></Field>
          <Field label="Start"><input required type="time" value={when.start} onChange={set('start')} className={inputCls} /></Field>
          <Field label="End"><input required type="time" value={when.end} onChange={set('end')} className={inputCls} /></Field>
        </div>
        {invalid ? <p role="alert" className="text-sm text-danger">End time must be after start time.</p>
          : <BookConfirm key={`${room.id}${when.date}${when.start}${when.end}`} roomId={room.id} roomName={[room.code, room.name].filter(Boolean).join(' · ')} building={building.name}
            needsApproval={needsApproval} start={toIso(when.date, when.start)} end={toIso(when.date, when.end)} onCancel={closeBook} onPendingChange={setSaving} />}
      </div>
    </Dialog>}
  </>
}
