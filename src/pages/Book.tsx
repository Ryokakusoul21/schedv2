import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { Buildings, CalendarBlank, CalendarPlus, CaretDown, ChatCircleText, Check, Clock, Cube, DoorOpen, MagnifyingGlass, MapTrifold, UsersThree } from '@phosphor-icons/react'
import { useRoomsNow } from '../hooks/useData'
import { useEquipmentOptions, useFindRooms, type FoundRoom } from '../hooks/useBooking'
import { useBuildings, useFloors, usePublishedFloorPlans, useRoomList, type Floor } from '../hooks/useStaffData'
import { AssistantChat } from '../components/AssistantChat'
import { BookConfirm } from '../components/BookConfirm'
import { Dialog } from '../components/Dialog'
import { DirectoryRoomDetails, canReserve, roomAvailability, type DirectoryRoom } from '../components/RoomDirectory'
import { CampusFloorPicker, FloorPlanView } from '../components/FloorPlan'
import { RoomResults } from '../components/RoomResults'
import { RoomTimeline, type BookingExtras, type Focus, type Slot } from '../components/RoomTimeline'
import { Button, Card, ErrorState, Skeleton, cx } from '../components/ui'
import { Field, inputCls } from '../components/form'
import { fmtRange, fmtTime, manilaDate, manilaTime } from '../lib/format'
import { busyFor, currentMinute, roomDisplayName, toMin, useRoomDay, type Busy } from '../lib/roomDay'
import type { RoomNow } from '../lib/types'
import { useView } from '../lib/view'

// Asia/Manila is UTC+8 with no DST, so a fixed offset is exact.
const toIso = (date: string, time: string) => `${date}T${time}:00+08:00`
const validInstant = (value: string | null) => value && Number.isFinite(Date.parse(value)) ? value : null
const ROOM_PAGE_SIZE = 6
const DISCOVERY_VIEWS = [
  { id: 'map', label: 'Floor plan', icon: MapTrifold },
  { id: 'timeline', label: 'Timeline', icon: CalendarBlank },
] as const

export default function Book() {
  const [params, setParams] = useSearchParams()
  const directRoom = params.get('room')
  const pStart = validInstant(params.get('start'))
  const pEnd = validInstant(params.get('end'))
  const { view } = useView()
  const compact = view === 'faculty' || view === 'dept_head'
  const [tab, setTab] = useState<'chat' | 'form'>('chat')
  const [browse, setBrowse] = useState<'search' | 'now'>('search')
  const [discoveryView, setDiscoveryView] = useState<(typeof DISCOVERY_VIEWS)[number]['id']>('map')
  const [timelineView, setTimelineView] = useState<'day' | 'week'>('day')
  const [selectedRoom, setSelectedRoom] = useState('')
  const [inspectedBlock, setInspectedBlock] = useState<Busy>()
  const [reviewRoom, setReviewRoom] = useState(false)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const detailsOpener = useRef<HTMLElement | null>(null)
  const searchFormRef = useRef<HTMLFormElement>(null)
  const setBookingPending = (pending: boolean) => { savingRef.current = pending; setSaving(pending) }
  const closeReview = useCallback(() => { if (!savingRef.current) setReviewRoom(false) }, [])

  const buildings = useBuildings()
  const loadDirectory = compact && !directRoom
  const floorQuery = useFloors(loadDirectory)
  const catalog = useRoomList(loadDirectory)
  const floorPlans = usePublishedFloorPlans(loadDirectory)
  const equipOptions = useEquipmentOptions()
  const rooms = useRoomsNow(!compact || Boolean(directRoom) || browse === 'now')
  const find = useFindRooms()

  const [initialWindow] = useState(() => {
    const halfHour = 30 * 60 * 1000
    let from = new Date(Math.ceil(Date.now() / halfHour) * halfHour)
    let to = new Date(from.getTime() + 2 * halfHour)
    // The form represents one campus day. At midnight start the next day's first slot.
    if (manilaDate(from.toISOString()) !== manilaDate(to.toISOString())) {
      from = new Date(toIso(manilaDate(to.toISOString()), '00:00'))
      to = new Date(from.getTime() + 2 * halfHour)
    }
    return { start: pStart || from.toISOString(), end: pEnd || to.toISOString() }
  })
  const [date, setDate] = useState(manilaDate(initialWindow.start))
  const schedule = useRoomDay(date, loadDirectory && browse !== 'now')
  const [start, setStart] = useState(manilaTime(initialWindow.start))
  const [end, setEnd] = useState(manilaTime(initialWindow.end))
  const [timeSelected, setTimeSelected] = useState(Boolean(pStart && pEnd))
  const [attendees, setAttendees] = useState('')
  const [equipment, setEquipment] = useState<string[]>([])
  const [accessible, setAccessible] = useState(false)
  const [building, setBuilding] = useState('')
  const [floorId, setFloorId] = useState('')
  const [picked, setPicked] = useState<FoundRoom | null>(null)
  const [searched, setSearched] = useState<{ start: string; end: string; capacity?: number } | null>(null)
  const [slotApproval, setSlotApproval] = useState<boolean | null>(null)
  const location = useLocation()
  const incoming = location.state?.assistant
  const [extras, setExtras] = useState<BookingExtras | null>(() =>
    incoming && incoming.room === directRoom && incoming.start === pStart && incoming.end === pEnd ? incoming.extras : null)
  const [focus, setFocus] = useState<Focus | null>(null)
  const clearSearch = () => { find.reset(); setSearched(null); setPicked(null); setInspectedBlock(undefined) }
  const inspectRoom = (id: string, block?: Busy) => {
    if (document.activeElement instanceof HTMLElement) detailsOpener.current = document.activeElement
    setSelectedRoom(id); setInspectedBlock(block)
  }
  const closeDetails = () => { setSelectedRoom(''); setInspectedBlock(undefined); detailsOpener.current?.focus() }
  const pickSlot = (s: Slot) => {
    setDate(s.date); setStart(s.start); setEnd(s.end); setTimeSelected(true)
    if (compact) { clearSearch(); inspectRoom(s.roomId); return }
    setSlotApproval(s.needsApproval); setExtras(s.extras ?? null); setParams({ room: s.roomId })
  }

  const invalidRange = !date || !start || !end || end <= start
  const cap = attendees ? Number(attendees) : undefined

  const run = (d = date, s = start, e = end) => {
    if (!d || !s || !e || e <= s) return
    const a = { start: toIso(d, s), end: toIso(d, e) }
    setBrowse('search')
    if (compact) setDiscoveryView('map')
    setPicked(null); setSearched({ ...a, capacity: cap })
    find.mutate({ ...a, capacity: cap, equipment, accessible, building: building || undefined })
  }
  const submit = (e: FormEvent) => { e.preventDefault(); setTimeSelected(true); run() }

  // Arriving from a "room is free" / "room unavailable" notification: search straight away.
  const auto = useRef(false)
  useEffect(() => {
    if (auto.current || directRoom || !pStart || !pEnd) return
    auto.current = true
    run(manilaDate(pStart), manilaTime(pStart), manilaTime(pEnd))
  }) // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Direct mode: a specific room chosen elsewhere (e.g. the "Free right now" list) ----
  if (directRoom) {
    const r = rooms.data?.find((x) => x.room_id === directRoom)
    return (
      <div className="workspace-page room-search space-y-5">
        <h1>Book a room</h1>
        {rooms.isLoading ? <Skeleton className="h-64" /> : rooms.isError ? (
          <ErrorState message={(rooms.error as Error).message} onRetry={() => rooms.refetch()} />
        ) : !r ? (
          <Card className="p-4 text-sm">That room isn’t available. <button className="font-semibold text-primary" onClick={() => setParams({})}>Search for a room instead</button></Card>
        ) : (
          <>
            <DirectTimes date={date} start={start} end={end} setDate={setDate} setStart={setStart} setEnd={setEnd} invalid={invalidRange} />
            {!invalidRange && <BookConfirm key={`${r.room_id}${date}${start}${end}`} roomId={r.room_id} roomName={r.name} building={r.building} needsApproval={slotApproval ?? r.status === 'needs_approval'} start={toIso(date, start)} end={toIso(date, end)} attendees={extras?.attendees} source={extras?.source} suggestionId={extras?.suggestionId} initialTitle={extras?.title} initialRepeat={extras?.repeat} initialUntil={extras?.until} />}
            <button className="text-sm font-semibold text-primary" onClick={() => { setSlotApproval(null); setExtras(null); setParams({}) }}>Search other rooms instead</button>
          </>
        )}
      </div>
    )
  }

  const buildingName = building ? buildings.data?.find(b => b.id === building)?.name : undefined
  const showSearch = compact || tab === 'form'
  const advancedCount = equipment.length + Number(accessible)
  const setSearchTime = (setter: (value: string) => void, value: string) => { setter(value); setTimeSelected(true) }
  const pickFreeRoom = (r: RoomNow) => {
    if (compact) {
      const now = Date.now()
      const from = new Date(Math.floor(now / 60_000) * 60_000)
      const d = manilaDate(from.toISOString())
      const to = new Date(Math.min(now + 3_600_000, r.free_until ? Date.parse(r.free_until) : Infinity, Date.parse(toIso(d, '23:59'))))
      const fromTime = manilaTime(from.toISOString())
      const toTime = manilaTime(to.toISOString())
      setDate(d); setStart(fromTime); setEnd(toTime > fromTime ? toTime : '')
      setTimeSelected(true); setSlotApproval(r.status === 'needs_approval')
    }
    setParams({ room: r.room_id })
  }
  const activeBuildings = (buildings.data ?? []).filter(b => b.active && (!building || b.id === building))
  const buildingsById = new Map(activeBuildings.map(b => [b.id, b]))
  const floors = floorQuery.data ?? []
  const floorsById = new Map(floors.map(floor => [floor.id, floor]))
  const roomsById = new Map(schedule.data?.rooms.map(room => [room.id, room]))
  const busy = busyFor(schedule.data, date)
  const now = currentMinute(date)
  const entries: DirectoryRoom[] = []
  for (const room of catalog.data ?? []) {
    const location = buildingsById.get(room.building_id)
    if (!room.active || !location || (floorId && room.floor_id !== floorId) || (cap && room.capacity < cap)
      || (accessible && !room.accessible) || !equipment.every(item => room.equipment.includes(item))) continue
    const blocks = busy.get(room.id) ?? []
    entries.push({ room, building: location, floor: floorsById.get(room.floor_id), blocks,
      status: roomAvailability(roomsById.get(room.id), blocks, toMin(start), toMin(end), now) })
  }
  const rank = new Map(find.data?.results.map((room, index) => [room.room_id, index]))
  const sortedEntries = [...entries].sort((a, b) => {
    const byCode = a.room.code.localeCompare(b.room.code, undefined, { numeric: true })
    if (!searched) return byCode
    return Number(canReserve(b.status)) - Number(canReserve(a.status)) || (rank.get(a.room.id) ?? 1000) - (rank.get(b.room.id) ?? 1000) || byCode
  })
  const freeCount = entries.filter(entry => entry.status === 'available').length
  const approvalCount = entries.filter(entry => entry.status === 'approval').length
  const scopedRoomIds = new Set(entries.map(entry => entry.room.id))
  const currentRoom = entries.find(entry => entry.room.id === selectedRoom)
  const selectedFloor = floorsById.get(floorId)
  const selectedFloorBuilding = selectedFloor && buildings.data?.find(item => item.id === selectedFloor.building_id)
  const selectedFloorLayout = floorPlans.data?.find(plan => plan.floor_id === selectedFloor?.id)?.layout
  const activeCatalogRoomIds = catalog.data ? new Set(catalog.data.filter(room => room.active).map(room => room.id)) : undefined
  const selectedFloorLayoutWithoutArchived = selectedFloorLayout?.filter(item => !('room_id' in item) || !item.room_id || !activeCatalogRoomIds || activeCatalogRoomIds.has(item.room_id))
  const referenceQueries = [buildings, floorQuery, catalog]
  const referenceError = referenceQueries.find(query => query.isError)
  const roomRange = invalidRange ? undefined : { start: toIso(date, start), end: toIso(date, end) }
  const floorOptions = floors.filter(floor => floor.building_id === building)
  const chooseFloor = (floor: Floor) => { clearSearch(); setBuilding(floor.building_id); setFloorId(floor.id) }

  const whenFields = <>
    <Field label="Date"><input required type="date" value={date} onChange={e => setSearchTime(setDate, e.target.value)} className={inputCls} /></Field>
    <div className="book-time-fields">
      <Field label={compact ? 'Start time' : 'Start'}><input required type="time" value={start} onChange={e => setSearchTime(setStart, e.target.value)} className={inputCls} /></Field>
      <Field label={compact ? 'End time' : 'End'}><input required type="time" value={end} onChange={e => setSearchTime(setEnd, e.target.value)} className={inputCls} /></Field>
    </div>
  </>
  const seatsField = <Field label={compact ? 'Seats (optional)' : 'Seats'}><input type="number" min={1} inputMode="numeric" value={attendees} onChange={e => setAttendees(e.target.value)} className={inputCls} placeholder="Any" /></Field>
  const buildingField = <Field label="Building">
    <select aria-label="Building" value={building} onChange={e => { setBuilding(e.target.value); setFloorId('') }} className={inputCls}>
      <option value="">Any building</option>
      {buildings.data?.filter(b => b.active).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
    </select>
  </Field>
  const floorField = <Field label="Floor">
    <select aria-label="Floor" value={floorId} disabled={!building || floorQuery.isLoading} onChange={e => setFloorId(e.target.value)} className={inputCls}>
      <option value="">All floors</option>
      {floorOptions.map(floor => <option key={floor.id} value={floor.id}>{floor.name}</option>)}
    </select>
  </Field>
  const advancedFields = <>
    {!!equipOptions.data?.length && <div>
      <p className="book-label" id="equip-label">Equipment</p>
      <div className="book-chips" role="group" aria-labelledby="equip-label">
        {equipOptions.data.map(q => {
          const on = equipment.includes(q)
          return <button key={q} type="button" aria-pressed={on} onClick={() => { clearSearch(); setEquipment(on ? equipment.filter(x => x !== q) : [...equipment, q]) }}>
            {on && <Check size={12} weight="bold" aria-hidden="true" />}{q}
          </button>
        })}
      </div>
    </div>}
    <label className="book-check"><input type="checkbox" checked={accessible} onChange={e => setAccessible(e.target.checked)} />Wheelchair accessible</label>
  </>
  const submitButton = <Button type="submit" className="book-submit" disabled={find.isPending || invalidRange}><MagnifyingGlass size={18} weight="bold" aria-hidden="true" />{find.isPending ? 'Searching…' : 'Find rooms'}</Button>
  const rangeError = end && start && end <= start && <p role="alert" className="text-sm text-danger">End time must be after start time.</p>

  return (
    <div className={cx('book', compact && 'book-compact')}>
      <header className="book-head">
        <div className="min-w-0">
          <h1>Find a room</h1>
          <p>{compact ? 'Browse campus rooms and check a time before you reserve.' : 'Nothing is booked until you confirm.'}</p>
        </div>
        {compact && <div className="book-head-actions">
          <Link className="book-switch" to="/book/venue"><CalendarPlus size={15} aria-hidden="true" />Book a court or stage</Link>
          <Link className="book-switch" to="/campus-3d?mode=find"><Cube size={15} aria-hidden="true" />3D campus view</Link>
        </div>}
        {!compact && (tab === 'chat'
          ? <button type="button" className="book-switch" onClick={() => setTab('form')}><MagnifyingGlass size={15} aria-hidden="true" />Search by date and time instead</button>
          : <button type="button" className="book-switch" onClick={() => setTab('chat')}><ChatCircleText size={15} aria-hidden="true" />Book with the copilot</button>)}
      </header>

      {!compact && <div className="flex flex-wrap gap-x-5 gap-y-1">
        <Link className="timetable-link" to="/book/venue">Book a court or stage</Link>
        <Link className="timetable-link" to="/campus-3d?mode=find">Find a room in 3D campus view</Link>
      </div>}
      {!showSearch ? <div className="book-stack">
        <AssistantChat onUseForm={() => setTab('form')} onFocus={(f) => setFocus({ ...f, key: Date.now() })} />
        <RoomTimeline onPick={pickSlot} focus={focus} onClearFocus={() => setFocus(null)} />
      </div> : <div className={compact ? 'book-search-layout' : 'book-grid'}>
        <aside className="book-search" aria-label="Search filters">
          <form ref={searchFormRef} id="booking-search" onSubmit={submit} onChange={clearSearch} className="book-form">
            {compact ? <>
              <div className="book-search-fields">{whenFields}{seatsField}{buildingField}{floorField}{submitButton}</div>
              {rangeError}
              <div className="book-tools">
                <details className="book-filters">
                  <summary className="book-utility"><CaretDown size={14} aria-hidden="true" />More filters{advancedCount > 0 && <span className="book-count">{advancedCount}</span>}</summary>
                  <div className="book-filter-fields">{advancedFields}</div>
                </details>
                <div className="book-browse-actions">
                  <button type="button" className="book-utility" aria-pressed={browse === 'now'} onClick={() => setBrowse(browse === 'now' ? 'search' : 'now')}><Clock size={16} aria-hidden="true" />Free now</button>
                </div>
              </div>
            </> : <>
              <fieldset className="book-group"><legend>When</legend>{whenFields}{rangeError}</fieldset>
              <fieldset className="book-group"><legend>Room needs</legend><div className="grid grid-cols-2 gap-3">{seatsField}{buildingField}</div>{advancedFields}</fieldset>
              {submitButton}
            </>}
          </form>
        </aside>

        {compact ? <>
          <div className="directory-toolbar"><div className="directory-views" role="group" aria-label="Room view">
            {DISCOVERY_VIEWS.map(({ id, label, icon: Icon }) => <button type="button" key={id} aria-pressed={browse !== 'now' && discoveryView === id}
              onClick={() => { setBrowse('search'); setDiscoveryView(id) }}><Icon size={17} aria-hidden="true" />{label}</button>)}
          </div>
          {searched && browse !== 'now' && discoveryView === 'map' && find.data && <p className="directory-summary" role="status">
            <strong>{freeCount}</strong> free{approvalCount > 0 && <> · <strong>{approvalCount}</strong> need approval</>}</p>}
          </div>
          {referenceError ? <ErrorState message={(referenceError.error as Error).message} onRetry={() => referenceError.refetch()} />
            : referenceQueries.some(query => query.isLoading) ? <Skeleton className="h-40" />
            : browse === 'now' ? <FreeNow compact rooms={rooms} roomIds={scopedRoomIds} seats={cap} building={buildingName} onPick={pickFreeRoom} />
            : discoveryView === 'map' && floorPlans.isLoading ? <Skeleton className="h-80" />
            : !date ? <div className="directory-empty"><h2>Choose a date</h2><p>Select the day you want to check.</p></div>
            : discoveryView !== 'timeline' && schedule.isError ? <ErrorState message={schedule.error.message} onRetry={() => schedule.refetch()} />
            : discoveryView !== 'timeline' && schedule.isLoading ? <Skeleton className="h-40" />
            : <div className={cx('directory-workspace', currentRoom && 'has-details', discoveryView === 'timeline' && 'has-timeline', discoveryView === 'map' && 'has-floor-plan')}>
              <div className="room-discovery-content">
                {discoveryView === 'timeline' ? <RoomTimeline scope={{ date, start, end, roomIds: scopedRoomIds, view: timelineView, onViewChange: setTimelineView,
                  onDateChange: value => { setSearchTime(setDate, value); clearSearch() }, onInspect: inspectRoom }} onPick={pickSlot} />
                  : floorPlans.isError ? <div className="directory-empty" role="status"><h2>Floor plans unavailable</h2><p>Check the Timeline while the layout is unavailable.</p>
                    <div className="flex gap-4"><button type="button" className="book-link" onClick={() => floorPlans.refetch()}>Retry</button><button type="button" className="book-link" onClick={() => setDiscoveryView('timeline')}>Open timeline</button></div></div>
                  : selectedFloor && selectedFloorBuilding ? <FloorPlanView building={selectedFloorBuilding} floor={selectedFloor}
                    floors={floors.filter(item => item.building_id === selectedFloor.building_id)} onChooseFloor={chooseFloor}
                    entries={sortedEntries.filter(entry => entry.floor?.id === selectedFloor.id)} layout={selectedFloorLayoutWithoutArchived}
                    sourceImagePath={floorPlans.data?.find(plan => plan.floor_id === selectedFloor.id)?.source_image_path}
                    selectedRoom={selectedRoom} onChooseRoom={inspectRoom} onBack={() => setFloorId('')} />
                  : <CampusFloorPicker buildings={activeBuildings} floors={floors} entries={sortedEntries} buildingId={building}
                    onChooseBuilding={id => { setBuilding(id); setFloorId(''); clearSearch() }} onChooseFloor={chooseFloor}
                    onBackToCampuses={() => { setBuilding(''); setFloorId(''); clearSearch() }} />}
                {discoveryView === 'map' && searched && find.data && !entries.some(entry => canReserve(entry.status)) && (
                  <details className="directory-panel directory-alternatives"><summary>Other options and waitlist</summary>
                    <RoomResults data={find.data.relaxed_building ? find.data : { ...find.data, results: [] }} searched={searched}
                      onPick={room => { setBuilding(room.building_id); setFloorId(''); clearSearch(); inspectRoom(room.room_id) }}
                      onRetime={(d, s, e) => { setDate(d); setStart(s); setEnd(e); run(d, s, e) }} pageSize={ROOM_PAGE_SIZE} />
                  </details>
                )}
                {discoveryView === 'map' && searched && find.isError && <ErrorState message={find.error.message} onRetry={() => run()} />}
              </div>
              {currentRoom && schedule.data && <DirectoryRoomDetails entry={currentRoom} range={roomRange && fmtRange(`[${roomRange.start},${roomRange.end})`)} inspectedBlock={inspectedBlock}
                onClose={closeDetails} onReserve={() => setReviewRoom(true)} />}
            </div>}
        </> : <section className="book-results" aria-label="Rooms" aria-live="polite">
          {find.isError ? <ErrorState message={(find.error as Error).message} onRetry={() => run()} />
            : find.isPending ? <div className="space-y-2" role="status" aria-label="Finding rooms">{[0, 1, 2].map(i => <Skeleton key={i} className="h-14" />)}</div>
            : picked && searched ? (
              <BookConfirm roomId={picked.room_id} roomName={picked.name} building={picked.building} needsApproval={!picked.instant} start={searched.start} end={searched.end} attendees={searched.capacity} onCancel={() => setPicked(null)} />
            ) : find.data && searched ? (
              <div className="book-panel">
                <div className="book-panel-head"><span className="book-panel-title">Search results</span><button type="button" className="book-link" onClick={clearSearch}>Show rooms free now</button></div>
                <div className="book-panel-body"><RoomResults data={find.data} searched={searched} onPick={setPicked}
                  onRetime={(d, s, e) => { setDate(d); setStart(s); setEnd(e); run(d, s, e) }} /></div>
              </div>
            ) : <FreeNow rooms={rooms} seats={cap} building={buildingName} onPick={pickFreeRoom} />}
        </section>}
      </div>}
      {compact && reviewRoom && currentRoom && roomRange && <Dialog title="Reserve a room" onClose={closeReview} closeDisabled={saving}>
        <BookConfirm roomId={currentRoom.room.id} roomName={[currentRoom.room.code, roomDisplayName(currentRoom.room)].filter(Boolean).join(' · ')} building={currentRoom.building.name}
          needsApproval={roomsById.get(currentRoom.room.id)?.needs_approval === true} {...roomRange} attendees={cap}
          onCancel={closeReview} onPendingChange={setBookingPending} />
      </Dialog>}
    </div>
  )
}

/** Live list of rooms free at this moment (room_status_now). Picking one opens the existing direct-booking flow. */
function FreeNow({ rooms, seats, building, onPick, compact = false, roomIds }: { rooms: ReturnType<typeof useRoomsNow>; seats?: number; building?: string; onPick: (room: RoomNow) => void; compact?: boolean; roomIds?: ReadonlySet<string> }) {
  const [visible, setVisible] = useState(ROOM_PAGE_SIZE)
  const list = (rooms.data ?? [])
    .filter(r => (r.status === 'available' || r.status === 'needs_approval') && (!seats || r.capacity >= seats) && (!building || r.building === building) && (!roomIds || roomIds.has(r.room_id)))
    .sort((a, b) => (b.free_until ?? '9').localeCompare(a.free_until ?? '9') || a.name.localeCompare(b.name))
  const filtered = !!seats || !!building
  return <div className="book-panel">
    <div className="book-panel-head">
      <span className="book-panel-title"><span className="book-live" aria-hidden="true" />Free right now{rooms.data && <span className="book-count">{list.length}</span>}</span>
      {(!compact || filtered) && <span className="book-panel-meta">{filtered ? `Matching ${[seats && `${seats}+ seats`, building].filter(Boolean).join(' · ')}` : 'Updates every 30 seconds'}</span>}
    </div>
    <div className="book-panel-body">
      {rooms.isLoading ? <div className={compact ? 'space-y-2' : 'book-cards'}>{[0, 1, 2].map(i => <Skeleton key={i} className={compact ? 'h-12' : 'h-24'} />)}</div>
        : rooms.isError ? <ErrorState message={(rooms.error as Error).message} onRetry={() => rooms.refetch()} />
        : !list.length ? <div className="book-empty"><DoorOpen size={20} aria-hidden="true" /><div><p className="font-semibold">No rooms free at the moment{filtered ? ' that match' : ''}</p><p>Search by date and time for later.</p></div></div>
        : compact ? <ul>{list.slice(0, visible).map(r => <li className="book-room-row" key={r.room_id}>
          <div><h3>{r.name}</h3><p className="schedule-caption">{r.building} · {r.capacity} seats{r.free_until && ` · Free until ${fmtTime(new Date(r.free_until))}`}</p></div>
          <Button type="button" variant="outline" onClick={() => onPick(r)} aria-label={`${r.status === 'available' ? 'Book room' : 'Request approval for'} ${r.name}`}>{r.status === 'available' ? 'Book room' : 'Request approval'}</Button>
        </li>)}</ul>
        : <ul className="book-cards">{list.map(r => {
          const instant = r.status === 'available'
          return <li key={r.room_id}><button type="button" className="book-card" onClick={() => onPick(r)} aria-label={`${instant ? 'Book' : 'Request'} ${r.name}, ${r.building}`}>
            <span className="book-card-top"><span className="book-card-name">{r.name}</span><span className={cx('book-tag', instant ? 'is-instant' : 'is-approval')}>{instant ? 'Instant' : 'Needs approval'}</span></span>
            <span className="book-card-meta"><Buildings size={13} aria-hidden="true" />{r.building}</span>
            <span className="book-card-foot"><span><UsersThree size={13} aria-hidden="true" />{r.capacity} seats</span><span><Clock size={13} aria-hidden="true" />{r.free_until ? `Free until ${fmtTime(new Date(r.free_until))}` : 'Free for the rest of the day'}</span></span>
          </button></li>
        })}</ul>}
      {compact && !rooms.isError && visible < list.length && <button type="button" className="book-link mt-3" onClick={() => setVisible(n => n + ROOM_PAGE_SIZE)}>Show more rooms</button>}
    </div>
  </div>
}

function DirectTimes(p: { date: string; start: string; end: string; setDate: (v: string) => void; setStart: (v: string) => void; setEnd: (v: string) => void; invalid: boolean }) {
  return (
    <Card className="space-y-3 p-4">
      <Field label="Date"><input required type="date" value={p.date} onChange={(e) => p.setDate(e.target.value)} className={inputCls} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Start"><input required type="time" value={p.start} onChange={(e) => p.setStart(e.target.value)} className={inputCls} /></Field>
        <Field label="End"><input required type="time" value={p.end} onChange={(e) => p.setEnd(e.target.value)} className={inputCls} /></Field>
      </div>
      {p.invalid && <p role="alert" className="text-sm text-danger">End time must be after start time.</p>}
    </Card>
  )
}
