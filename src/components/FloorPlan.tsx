import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ArrowLeft, ArrowRight, ArrowClockwise, ArrowsIn, ArrowsOut, Buildings, Check, Compass, Copy, DoorOpen, ImageSquare, MagicWand, Plus, Question, Trash, WarningCircle } from '@phosphor-icons/react'
import type { Building, Floor, FloorPlanItem, Room } from '../hooks/useStaffData'
import type { DirectoryRoom } from './RoomDirectory'
import { canReserve } from './RoomDirectory'
import { buildingCampus } from '../lib/campus'
import { Button, cx } from './ui'
import { FloorPlanScene } from './FloorPlanScene'
import { supabase } from '../lib/supabase'
import { useSignedUrl } from '../hooks/usePhotos'
import { detectRoomsInImage, matchFloorPlanLabels, type DetectedRoomLabel, type DetectedRoomSuggestion } from '../lib/floorPlanDetect'
import { callFunction } from '../lib/functions'

const W = 1000, H = 600
const campusName = (building: Building) => buildingCampus(building) || 'Unassigned campus'
const statusText = (status: DirectoryRoom['status']) => status === 'available' ? 'Available' : status === 'approval' ? 'Approval required' : status === 'pending' ? 'Pending' : status === 'occupied' ? 'Booked' : status === 'closed' ? 'Outside hours' : status === 'past' ? 'Past' : status === 'time' ? 'Choose a time' : 'Unavailable'
const id = () => `fp-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`
const snap = (n: number) => Math.round(n / 25) * 25
const bound = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
const roomKind = (item: FloorPlanItem): item is Extract<FloorPlanItem, { kind: 'room' }> => item.kind === 'room'
const furnitureKind = (item: FloorPlanItem): item is Extract<FloorPlanItem, { kind: 'furniture' }> => item.kind === 'furniture'
const boxKind = (item: FloorPlanItem): item is Exclude<FloorPlanItem, { kind: 'opening' }> => item.kind !== 'opening'
const roomRect = (item: Extract<FloorPlanItem, { kind: 'room' }>) => item.rotation === 90
  ? { x: item.x + (item.w - item.h) / 2, y: item.y + (item.h - item.w) / 2, w: item.h, h: item.w }
  : { x: item.x, y: item.y, w: item.w, h: item.h }
const planBounds = (item: Exclude<FloorPlanItem, { kind: 'opening' }>) => item.kind === 'wall'
  ? item.rotation === 90 ? { x: item.x, y: item.y, w: 0, h: item.w } : { x: item.x, y: item.y, w: item.w, h: 0 }
  : item.rotation === 90
    ? { x: item.x + (item.w - item.h) / 2, y: item.y + (item.h - item.w) / 2, w: item.h, h: item.w }
    : { x: item.x, y: item.y, w: item.w, h: item.h }
const containFurniture = (item: Extract<FloorPlanItem, { kind: 'furniture' }>, room: Extract<FloorPlanItem, { kind: 'room' }>) => {
  const roomBox = roomRect(room), itemBox = planBounds(item), pad = 8
  const offsetX = itemBox.x - item.x, offsetY = itemBox.y - item.y
  const maxX = roomBox.x + roomBox.w - itemBox.w - pad - offsetX
  const maxY = roomBox.y + roomBox.h - itemBox.h - pad - offsetY
  return { ...item, x: bound(item.x, roomBox.x + pad - offsetX, Math.max(roomBox.x + pad - offsetX, maxX)), y: bound(item.y, roomBox.y + pad - offsetY, Math.max(roomBox.y + pad - offsetY, maxY)) }
}
const localRoomSide = (side: Extract<FloorPlanItem, { kind: 'opening' }>['side'], rotation: number) => {
  if (rotation !== 90) return side
  return ({ north: 'east', east: 'south', south: 'west', west: 'north' } as const)[side]
}
const rotatedSide = (side: Extract<FloorPlanItem, { kind: 'opening' }>['side']) => ({ north: 'east', east: 'south', south: 'west', west: 'north' } as const)[side]

export function CampusFloorPicker({ buildings, floors, entries, buildingId, onChooseBuilding, onChooseFloor, onBackToCampuses }: {
  buildings: Building[]; floors: Floor[]; entries: DirectoryRoom[]; buildingId: string
  onChooseBuilding: (id: string) => void; onChooseFloor: (floor: Floor) => void; onBackToCampuses: () => void
}) {
  const groups = useMemo(() => [...new Set(buildings.map(campusName))].map(campus => ({ campus, buildings: buildings.filter(building => campusName(building) === campus) })), [buildings])
  const selectedBuilding = buildings.find(item => item.id === buildingId)
  const floorsForBuilding = floors.filter(floor => floor.building_id === buildingId).sort((a, b) => a.level - b.level)
  const roomsByFloor = new Map<string, DirectoryRoom[]>()
  for (const entry of entries) if (entry.floor) {
    const list = roomsByFloor.get(entry.floor.id) ?? []
    list.push(entry); roomsByFloor.set(entry.floor.id, list)
  }
  return <section className="floor-plan-picker" aria-label="Campus and floor selection" key={selectedBuilding?.id ?? 'campuses'}>
    {selectedBuilding ? <>
      <button type="button" className="floor-plan-back" onClick={onBackToCampuses}><ArrowLeft size={15} />All campuses</button>
      <header className="floor-plan-picker-head"><span><Buildings size={18} /></span><div><p>{campusName(selectedBuilding)}</p><h2>{selectedBuilding.name}</h2></div></header>
      <div className="floor-plan-floor-grid" aria-label={`Floors in ${selectedBuilding.name}`}>
        {floorsForBuilding.map(floor => {
          const rooms = roomsByFloor.get(floor.id) ?? [], available = rooms.filter(room => canReserve(room.status)).length
          return <button type="button" className="floor-plan-floor-card" key={floor.id} onClick={() => onChooseFloor(floor)}>
            <span className="floor-plan-floor-icon"><DoorOpen size={19} /></span><strong>{floor.name}</strong>
            <span className={cx('floor-plan-free', available > 0 && 'has-free')}>{rooms.length ? `${available} free of ${rooms.length}` : 'No rooms'}</span><ArrowRight size={16} aria-hidden="true" />
          </button>
        })}
        {!floorsForBuilding.length && <p className="floor-plan-empty">No floors have been added to this building.</p>}
      </div>
    </> : <>
      <header className="floor-plan-picker-head"><span><Compass size={18} /></span><div><p>Campus directory</p><h2>Choose a campus</h2></div></header>
      <div className="floor-plan-campus-grid">{groups.map(group => <section key={group.campus} className="floor-plan-campus-group">
        <h3>{group.campus}</h3><div>{group.buildings.map(building => {
          const inBuilding = entries.filter(entry => entry.building.id === building.id)
          const count = inBuilding.length, free = inBuilding.filter(entry => canReserve(entry.status)).length
          return <button type="button" key={building.id} className="floor-plan-building-card" onClick={() => onChooseBuilding(building.id)}>
            <span className="floor-plan-building-art" aria-hidden="true"><Buildings size={28} /></span><span><strong>{building.name}</strong><small className={cx('floor-plan-free', free > 0 && 'has-free')}>{count ? `${free} free of ${count}` : 'No rooms'}</small></span><ArrowRight size={16} aria-hidden="true" />
          </button>
        })}</div>
      </section>)}{!groups.length && <p className="floor-plan-empty">No buildings are available for these filters.</p>}</div>
    </>}
  </section>
}

export function FloorPlanView({ building, floor, floors, entries, layout, sourceImagePath, selectedRoom, onChooseRoom, onBack, onChooseFloor }: {
  building: Building; floor: Floor; floors: Floor[]; entries: DirectoryRoom[]; layout?: FloorPlanItem[]; sourceImagePath?: string | null; selectedRoom: string
  onChooseRoom: (id: string) => void; onBack: () => void; onChooseFloor: (floor: Floor) => void
}) {
  const sourceImage = useSignedUrl('floor-plans', sourceImagePath)
  const items = layout ?? [], available = entries.filter(entry => canReserve(entry.status)).length
  const placed = new Set(items.filter(roomKind).map(item => item.room_id))
  const missing = entries.filter(entry => !placed.has(entry.room.id))
  return <section className="floor-plan-view" aria-label="Interactive floor plan" key={floor.id}>
    <header className="floor-plan-view-head">
      <div><button type="button" className="floor-plan-back" onClick={onBack}><ArrowLeft size={15} />Back to floors</button>
        <nav aria-label="Floor plan location"><span>Campus</span><span>/</span><strong>{building.name}</strong><span>/</span><strong>{floor.name}</strong></nav>
        <p>{entries.length} rooms · {available} available for this time</p>
      </div>
      <label className="floor-plan-floor-select">Floor<select value={floor.id} aria-label="Choose floor" onChange={event => { const next = floors.find(item => item.id === event.target.value); if (next) onChooseFloor(next) }}>
        {floors.filter(item => item.building_id === building.id).sort((a, b) => a.level - b.level).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
    </header>
    {layout ? <div className="floor-plan-canvas"><FloorPlanScene items={items} rooms={entries.map(entry => entry.room)} entries={entries} backgroundImage={sourceImage.data} onChooseRoom={onChooseRoom} /></div>
      : <div className="floor-plan-unmapped" role="status"><WarningCircle size={20} /><div><strong>Floor plan not published</strong><span>The Registrar has not published a layout for this floor yet.</span></div></div>}
    {missing.length > 0 && <section className="floor-plan-unplaced" aria-label="Rooms without a position on the floor plan"><h3>{layout ? 'Rooms not shown on this plan' : 'Rooms on this floor'}</h3>
      <div>{missing.map(entry => <button key={entry.room.id} type="button" onClick={() => onChooseRoom(entry.room.id)}><strong>{entry.room.code}</strong><span>{entry.room.name}</span><small>{statusText(entry.status)}</small></button>)}</div>
    </section>}
    <div className="floor-plan-legend"><span><i className="is-free" />Available</span><span><i className="is-approval" />Approval needed</span><span><i className="is-busy" />Booked</span><span>Labels show room codes · details on hover</span></div>
  </section>
}

interface DragState { id: string; mode: 'move' | 'resize'; pointerId: number; x: number; y: number; rect: DOMRect; item: FloorPlanItem; items: FloorPlanItem[] }
const roomSeed = (count: number, index: number) => {
  const cols = Math.min(10, Math.ceil(Math.sqrt(count * 1.5))), rows = Math.ceil(count / cols)
  const cellW = 920 / cols, cellH = 520 / rows, col = index % cols, row = Math.floor(index / cols)
  return { x: 40 + col * cellW + 8, y: 40 + row * cellH + 8, w: Math.min(250, cellW - 16), h: Math.min(180, cellH - 16), rotation: 0 as const }
}
const featureSeed = {
  corridor: { x: 250, y: 270, w: 500, h: 60, rotation: 0 as const },
  stairs: { x: 30, y: 30, w: 120, h: 190, rotation: 0 as const },
  entrance: { x: 430, y: 500, w: 140, h: 70, rotation: 0 as const },
  elevator: { x: 820, y: 30, w: 110, h: 110, rotation: 0 as const },
  restroom: { x: 820, y: 170, w: 110, h: 110, rotation: 0 as const },
  storage: { x: 620, y: 390, w: 150, h: 100, rotation: 0 as const },
  office: { x: 620, y: 270, w: 150, h: 100, rotation: 0 as const },
}
const furnitureSizes: Record<Extract<FloorPlanItem, { kind: 'furniture' }>['furniture'], [number, number]> = {
  desk: [72, 44], chair: [28, 28], computer: [34, 30], teacher_table: [100, 54], whiteboard: [110, 18], aircon: [46, 28], server_rack: [42, 64],
}

export function FloorPlanEditor({ building, floor, rooms, draft, published, sourceImagePath, scaleX, scaleY, onSave, onPublish, busy, error }: {
  building: Building; floor: Floor; rooms: Room[]; draft?: FloorPlanItem[]; published?: FloorPlanItem[]
  sourceImagePath?: string | null; scaleX?: number | null; scaleY?: number | null
  onSave: (layout: FloorPlanItem[], sourceImagePath: string | null, scaleX: number | null, scaleY: number | null) => Promise<void>; onPublish: (layout: FloorPlanItem[]) => Promise<void>; busy: boolean; error?: string
}) {
  const activeRooms = rooms.filter(room => room.active)
  const activeRoomIds = new Set(activeRooms.map(room => room.id))
  const activeRoomKey = [...activeRoomIds].sort().join('|')
  const prepareLayout = (layout?: FloorPlanItem[]) => (layout ?? []).filter(item => !('room_id' in item) || !item.room_id || activeRoomIds.has(item.room_id))
  const [items, setItems] = useState<FloorPlanItem[]>(() => prepareLayout(draft ?? published))
  const [dirty, setDirty] = useState(false), [preview, setPreview] = useState(false), [actionError, setActionError] = useState('')
  const [maximized, setMaximized] = useState(false)
  const [toolsCollapsed, setToolsCollapsed] = useState(false)
  const [panelTab, setPanelTab] = useState<'rooms' | 'structure' | 'furniture'>('rooms')
  const [planZoom, setPlanZoom] = useState(1)
  const [roomSearch, setRoomSearch] = useState('')
  const [sourcePath, setSourcePath] = useState<string | null>(sourceImagePath ?? null)
  const [sourceUrl, setSourceUrl] = useState('')
  const [uploadingPlan, setUploadingPlan] = useState(false)
  const [detectingRooms, setDetectingRooms] = useState(false)
  const [detectionMessage, setDetectionMessage] = useState('')
  const [reviewRegions, setReviewRegions] = useState<(DetectedRoomSuggestion & { spaceType?: 'storage' | 'office'; spaceLabel?: string })[] | null>(null)
  const [selectedReviewIndex, setSelectedReviewIndex] = useState(0)
  const reviewList = useRef<HTMLUListElement>(null)
  const [planScaleX, setPlanScaleX] = useState<number | null>(scaleX ?? null)
  const [planScaleY, setPlanScaleY] = useState<number | null>(scaleY ?? null)
  const [selectedId, setSelectedId] = useState(''), [activeRoomId, setActiveRoomId] = useState('')
  const svg = useRef<SVGSVGElement>(null), drag = useRef<DragState | null>(null)
  useEffect(() => { let live = true; if (sourcePath) void supabase.storage.from('floor-plans').createSignedUrl(sourcePath, 300).then(({ data }) => { if (live) setSourceUrl(data?.signedUrl ?? '') }); else setSourceUrl(''); return () => { live = false } }, [sourcePath])
  const importPlanImage = async (file: File) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) { setActionError('Choose a PNG, JPEG, or WebP image under 10 MB.'); return }
    setUploadingPlan(true); setActionError('')
    try {
      const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
      const path = `${floor.id}/plan.${ext}`
      const { error: uploadError } = await supabase.storage.from('floor-plans').upload(path, file, { upsert: true, contentType: file.type })
      if (uploadError) throw uploadError
      setSourcePath(path); setDirty(true)
    } catch (cause) { setActionError(cause instanceof Error ? cause.message : 'Could not import the floor plan image.') }
    finally { setUploadingPlan(false) }
  }
  const placed = new Set(items.filter(roomKind).map(item => item.room_id))
  const unplaced = activeRooms.filter(room => !placed.has(room.id))
  const roomItems = items.filter(roomKind)
  const placedStructures = items.filter(item => item.kind === 'wall' || item.kind === 'feature')
  const draftExists = draft !== undefined, hasPublished = published !== undefined
  const detectRooms = async () => {
    if (!sourceUrl) { setActionError('Import a floor plan image first.'); return }
    setDetectingRooms(true); setActionError(''); setDetectionMessage('')
    try {
      const response = await fetch(sourceUrl)
      if (!response.ok) throw new Error('Could not read the imported plan image. Please retry the upload.')
      const image = await response.blob()
      const [regions, labelsResult] = await Promise.all([
        detectRoomsInImage(image),
        callFunction<{ labels: DetectedRoomLabel[] }>('detect-floor-plan', { floor_id: floor.id, path: sourcePath })
          .then(value => ({ labels: value.labels, error: '' }))
          .catch(error => ({ labels: [] as DetectedRoomLabel[], error: error instanceof Error ? error.message : 'Label reader unavailable.' })),
      ])
      if (!regions.length) { setDetectionMessage('No enclosed room areas were found. Try a clearer, high-contrast image or place rooms manually.'); return }
      const suggestions = matchFloorPlanLabels(regions, labelsResult.labels, unplaced)
      setReviewRegions(suggestions)
      setSelectedReviewIndex(0)
      setDetectionMessage(labelsResult.error ? 'Labels unavailable. Assign rooms manually.' : `Read ${labelsResult.labels.length} labels. Review suggested matches below.`)
    } catch (cause) { setActionError(cause instanceof Error ? cause.message : 'Could not detect rooms in this image.') }
    finally { setDetectingRooms(false) }
  }
  const applyDetections = () => {
    if (!reviewRegions) return
    const assigned = new Set<string>()
    const additions: FloorPlanItem[] = []
    for (const region of reviewRegions) {
      const x = Number.isFinite(region.x) ? bound(Math.round(region.x), 0, W - 20) : 0
      const y = Number.isFinite(region.y) ? bound(Math.round(region.y), 0, H - 20) : 0
      const w = Number.isFinite(region.w) ? bound(Math.round(region.w), 20, W - x) : 20
      const h = Number.isFinite(region.h) ? bound(Math.round(region.h), 20, H - y) : 20
      const geometry = { x, y, w, h, rotation: 0 as const }
      if (region.roomId && !assigned.has(region.roomId)) {
        assigned.add(region.roomId)
        additions.push({ id: region.roomId, kind: 'room', room_id: region.roomId, ...geometry })
      } else if (region.spaceType) {
        additions.push({ id: id(), kind: 'feature', feature: region.spaceType, label: region.spaceLabel?.trim() || region.label || (region.spaceType === 'storage' ? 'Storage room' : 'Office'), ...geometry })
      }
    }
    if (!additions.length) { setDetectionMessage('Select at least one room match to apply.'); return }
    setItems(previous => [...previous, ...additions]); setDirty(true); setReviewRegions(null)
    setDetectionMessage(`Applied ${additions.length} reviewed area${additions.length === 1 ? '' : 's'}. Check boundaries before publishing.`)
  }
  const updateDetectionMatch = (index: number, value: string) => setReviewRegions(previous => previous?.map((region, i) => {
    if (i !== index) return region
    if (value === 'space:storage' || value === 'space:office') return { ...region, roomId: '', spaceType: value.slice(6) as 'storage' | 'office' }
    return { ...region, roomId: value.startsWith('room:') ? value.slice(5) : '', spaceType: undefined }
  }) ?? null)
  const updateDetectionSpaceLabel = (index: number, spaceLabel: string) => setReviewRegions(previous => previous?.map((region, i) => i === index ? { ...region, spaceLabel } : region) ?? null)
  const removeDetectedArea = (index: number) => {
    if (!reviewRegions) return
    const remaining = reviewRegions.filter((_, i) => i !== index)
    setReviewRegions(remaining.length ? remaining : null)
    setSelectedReviewIndex(Math.min(index, Math.max(0, remaining.length - 1)))
    setDetectionMessage(remaining.length ? `Removed area. ${remaining.length} remain for review.` : 'All detected areas removed.')
  }
  const matchedDetectionCount = reviewRegions?.filter(region => region.roomId || region.spaceType).length ?? 0
  useEffect(() => {
    if (reviewRegions && selectedReviewIndex >= 0) reviewList.current?.children[selectedReviewIndex]?.scrollIntoView({ block: 'nearest' })
  }, [selectedReviewIndex, reviewRegions])
  useEffect(() => { if (!dirty) { setItems(prepareLayout(draft ?? published)); setPlanScaleX(scaleX ?? null); setPlanScaleY(scaleY ?? null) } }, [dirty, draft, published, activeRoomKey, scaleX, scaleY])
  useEffect(() => { if (!dirty) setSourcePath(sourceImagePath ?? null) }, [dirty, sourceImagePath])
  useEffect(() => {
    if (!maximized) return
    const previousOverflow = document.body.style.overflow
    const onKeyDown = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') setMaximized(false) }
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKeyDown)
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener('keydown', onKeyDown) }
  }, [maximized])
  const activeRoomItem = roomItems.find(item => item.room_id === activeRoomId)
  const selected = items.find(item => item.id === selectedId)
  const selectedOpening = selected?.kind === 'opening' ? selected : undefined
  const publishReady = unplaced.length === 0
  const visibleUnplaced = unplaced.filter(room => `${room.code} ${room.name}`.toLocaleLowerCase().includes(roomSearch.toLocaleLowerCase().trim()))
  const publishDisabledReason = !publishReady ? 'Place every room before publishing.' : dirty ? 'Save the draft before publishing.' : !draftExists ? 'Save a draft before publishing.' : ''
  const focusCanvas = () => { requestAnimationFrame(() => svg.current?.focus()) }
  const effectiveScaleX = planScaleX ?? (building.width_m ? building.width_m / W : null)
  const effectiveScaleY = planScaleY ?? (building.length_m ? building.length_m / H : null)
  const adjustZoom = (delta: number) => setPlanZoom(value => Math.max(.65, Math.min(2.2, Math.round((value + delta) * 100) / 100)))

  const chooseItem = (item: FloorPlanItem) => {
    setSelectedId(item.id)
    if (item.kind === 'room') setActiveRoomId(item.room_id)
    else if ('room_id' in item && item.room_id) setActiveRoomId(item.room_id)
  }
  const addRoom = (room: Room) => {
    const pos = roomSeed(Math.max(1, activeRooms.length), roomItems.length)
    const item: FloorPlanItem = { id: room.id, kind: 'room', room_id: room.id, ...pos }
    setItems(prev => [...prev, item]); setSelectedId(item.id); setActiveRoomId(item.room_id); setDirty(true); focusCanvas()
  }
  const addFeature = (feature: keyof typeof featureSeed) => {
    const geometry = featureSeed[feature]
    const item: FloorPlanItem = feature === 'storage' || feature === 'office'
      ? { id: id(), kind: 'feature', feature, label: feature === 'storage' ? 'Storage room' : 'Office', ...geometry }
      : { id: id(), kind: 'feature', feature, ...(feature === 'stairs' ? { direction: 'up' as const } : {}), ...geometry }
    setItems(prev => [...prev, item]); setSelectedId(item.id); setDirty(true); focusCanvas()
  }
  const updateSpaceLabel = (itemId: string, label: string) => {
    setItems(previous => previous.map(item => item.id === itemId && item.kind === 'feature' && (item.feature === 'storage' || item.feature === 'office') ? { ...item, label } : item))
    setDirty(true)
  }
  const addWall = () => {
    const item: FloorPlanItem = { id: id(), kind: 'wall', x: 300, y: 300, w: 180, h: 0, rotation: 0 }
    setItems(prev => [...prev, item]); setSelectedId(item.id); setDirty(true); focusCanvas()
  }
  const addOpening = (opening: 'door' | 'window') => {
    if (!activeRoomId) return
    const item: FloorPlanItem = { id: id(), kind: 'opening', opening, room_id: activeRoomId, side: 'south', offset: .5, span: 72, swing: 'left' }
    setItems(prev => [...prev, item]); setSelectedId(item.id); setDirty(true); focusCanvas()
  }
  const addFurniture = (furniture: Extract<FloorPlanItem, { kind: 'furniture' }>['furniture']) => {
    const room = activeRoomItem
    if (!room) return
    const b = roomRect(room), [targetW, targetH] = furnitureSizes[furniture]
    const w = Math.min(targetW, Math.max(12, b.w - 16)), h = Math.min(targetH, Math.max(12, b.h - 16))
    const count = items.filter(item => furnitureKind(item) && item.room_id === room.room_id).length
    const col = count % 4, row = Math.floor(count / 4), gx = b.x + Math.min(30 + col * (w + 10), Math.max(8, b.w - w - 8)), gy = b.y + Math.min(30 + row * (h + 10), Math.max(8, b.h - h - 8))
    const item: FloorPlanItem = { id: id(), kind: 'furniture', furniture, room_id: room.room_id, x: gx, y: gy, w, h, rotation: 0 }
    setItems(prev => [...prev, item]); setSelectedId(item.id); setDirty(true); focusCanvas()
  }
  const snapEdge = (value: number, edges: number[]) => {
    const candidates = [...edges, snap(value)].filter(candidate => Math.abs(candidate - value) <= 7)
    return candidates.sort((a, b) => Math.abs(a - value) - Math.abs(b - value))[0] ?? value
  }
  const onStartDrag = (event: PointerEvent<SVGGElement>, item: FloorPlanItem, mode: 'move' | 'resize') => {
    if (!svg.current || (item.kind === 'opening' && mode === 'resize')) return
    event.preventDefault(); event.stopPropagation(); event.currentTarget.setPointerCapture(event.pointerId); chooseItem(item)
    const rect = svg.current.getBoundingClientRect()
    drag.current = { id: item.id, mode, pointerId: event.pointerId, x: event.clientX, y: event.clientY, rect, item, items }
  }
  const movePointer = (event: PointerEvent<SVGSVGElement>) => {
    const state = drag.current
    if (!state || state.pointerId !== event.pointerId) return
    const dx = (event.clientX - state.x) * W / state.rect.width, dy = (event.clientY - state.y) * H / state.rect.height
    const original = state.item
    if (original.kind === 'opening') {
      const host = state.items.find((item): item is Extract<FloorPlanItem, { kind: 'room' }> => roomKind(item) && item.room_id === original.room_id)
      if (!host) return
      const box = roomRect(host), px = (event.clientX - state.rect.left) * W / state.rect.width, py = (event.clientY - state.rect.top) * H / state.rect.height
      const distances = [
        { side: 'north' as const, distance: Math.abs(py - box.y) },
        { side: 'east' as const, distance: Math.abs(px - (box.x + box.w)) },
        { side: 'south' as const, distance: Math.abs(py - (box.y + box.h)) },
        { side: 'west' as const, distance: Math.abs(px - box.x) },
      ]
      const visualSide = distances.sort((a, b) => a.distance - b.distance)[0].side
      const horizontal = visualSide === 'north' || visualSide === 'south'
      const rawOffset = horizontal ? (px - box.x) / box.w : (py - box.y) / box.h
      const visualOffset = bound(Math.round(rawOffset / .05) * .05, .1, .9)
      const baseSide = host.rotation === 90 ? ({ north: 'west', east: 'north', south: 'east', west: 'south' } as const)[visualSide] : visualSide
      const offset = host.rotation === 90 && (baseSide === 'east' || baseSide === 'west') ? 1 - visualOffset : visualOffset
      setItems(state.items.map(item => item.id === original.id && item.kind === 'opening' ? { ...item, side: baseSide, offset } : item))
      setDirty(true); return
    }
    if (state.mode === 'resize') {
      const rotated = original.rotation === 90
      const lengthDelta = original.kind === 'wall' ? rotated ? dy : dx : undefined
      const attached = roomKind(original) ? state.items.filter((item): item is Extract<FloorPlanItem, { kind: 'furniture' }> => furnitureKind(item) && item.room_id === original.room_id) : []
      const childBounds = attached.map(planBounds)
      const minW = roomKind(original) ? Math.max(40, ...(rotated ? childBounds.map(b => b.h + 16) : childBounds.map(b => b.w + 16))) : 20
      const minH = roomKind(original) ? Math.max(40, ...(rotated ? childBounds.map(b => b.w + 16) : childBounds.map(b => b.h + 16))) : 20
      const maxW = rotated ? H - original.y : W - original.x, maxH = rotated ? W - original.x : H - original.y
      const w = original.kind === 'wall' ? bound(snapEdge(original.w + (lengthDelta ?? 0), []), 20, rotated ? H - original.y : W - original.x)
        : bound(snapEdge(original.w + (rotated ? dy : dx), []), minW, maxW)
      const h = original.kind === 'wall' ? 0 : bound(snapEdge(original.h + (rotated ? dx : dy), []), minH, maxH)
      const resized = { ...original, w, h } as Exclude<FloorPlanItem, { kind: 'opening' }>
      setItems(state.items.map(item => {
        if (item.id === original.id) return resized
        if (roomKind(original) && roomKind(resized) && furnitureKind(item) && item.room_id === original.room_id) return containFurniture(item, resized)
        return item
      }))
      setDirty(true); return
    }
    const allBoxes = state.items.filter((item): item is Exclude<FloorPlanItem, { kind: 'opening' }> => item.kind !== 'opening' && item.id !== original.id)
    const originalBounds = planBounds(original)
    let newX = original.x + dx, newY = original.y + dy
    if (furnitureKind(original)) {
      const host = state.items.find((item): item is Extract<FloorPlanItem, { kind: 'room' }> => roomKind(item) && item.room_id === original.room_id)
      if (host) {
      const candidate = containFurniture({ ...original, x: snapEdge(newX, []), y: snapEdge(newY, []) }, host)
        newX = candidate.x; newY = candidate.y
      }
    } else {
      const xOffset = originalBounds.x - original.x, yOffset = originalBounds.y - original.y
      const xEdges = allBoxes.flatMap(item => { const b = planBounds(item); return [b.x, b.x + b.w, b.x - originalBounds.w, b.x + b.w - originalBounds.w] })
      const yEdges = allBoxes.flatMap(item => { const b = planBounds(item); return [b.y, b.y + b.h, b.y - originalBounds.h, b.y + b.h - originalBounds.h] })
      newX = bound(snapEdge(newX, xEdges), -xOffset, W - originalBounds.w - xOffset)
      newY = bound(snapEdge(newY, yEdges), -yOffset, H - originalBounds.h - yOffset)
    }
    const actualDx = newX - original.x, actualDy = newY - original.y
    const movedRoom = roomKind(original) ? { ...original, x: newX, y: newY } : undefined
    setItems(state.items.map(item => {
      if (item.id === original.id && boxKind(item)) return { ...item, x: newX, y: newY } as FloorPlanItem
      if (movedRoom && furnitureKind(item) && item.room_id === movedRoom.room_id) return containFurniture({ ...item, x: item.x + actualDx, y: item.y + actualDy }, movedRoom)
      return item
    }))
    setDirty(true)
  }
  const finishDrag = (event: PointerEvent<SVGSVGElement>) => { if (drag.current?.pointerId === event.pointerId) drag.current = null }
  const removeSelected = () => {
    if (!selected) return
    const removeIds = new Set([selected.id])
    if (roomKind(selected)) for (const item of items) if ('room_id' in item && item.room_id === selected.room_id) removeIds.add(item.id)
    setItems(prev => prev.filter(item => !removeIds.has(item.id))); setSelectedId('')
    if (roomKind(selected)) setActiveRoomId('')
    setDirty(true)
  }
  const duplicateSelected = () => {
    if (!selected || selected.kind === 'room') return
    const copyId = id()
    let duplicate: FloorPlanItem
    if (selected.kind === 'opening') {
      const offset = selected.offset < .75 ? bound(selected.offset + .15, .1, .9) : bound(selected.offset - .15, .1, .9)
      duplicate = { ...selected, id: copyId, offset }
    } else if (selected.kind === 'furniture') {
      const host = roomItems.find(room => room.room_id === selected.room_id)
      const clone = { ...selected, id: copyId, x: selected.x + 25, y: selected.y + 25 }
      duplicate = host ? containFurniture(clone, host) : clone
    } else {
      const bounds = planBounds(selected), offsetX = bounds.x - selected.x, offsetY = bounds.y - selected.y
      duplicate = { ...selected, id: copyId,
        x: bound(selected.x + 25, -offsetX, W - bounds.w - offsetX),
        y: bound(selected.y + 25, -offsetY, H - bounds.h - offsetY) }
    }
    setItems(prev => [...prev, duplicate]); setSelectedId(copyId)
    if ('room_id' in duplicate && duplicate.room_id) setActiveRoomId(duplicate.room_id)
    setDirty(true); focusCanvas()
  }
  const rotateSelected = () => {
    if (!selected) return
    if (selected.kind === 'opening') {
      setItems(prev => prev.map(item => item.id === selected.id && item.kind === 'opening'
        ? { ...item, side: rotatedSide(item.side), offset: item.side === 'east' || item.side === 'west' ? 1 - item.offset : item.offset } : item))
    } else if (roomKind(selected)) {
      const centerX = selected.x + selected.w / 2, centerY = selected.y + selected.h / 2
      const rotatedRoom = { ...selected, rotation: selected.rotation === 90 ? 0 as const : 90 as const }
      setItems(prev => prev.map(item => {
        if (item.id === selected.id && roomKind(item)) return rotatedRoom
        if (furnitureKind(item) && item.room_id === selected.room_id) {
          const cx = item.x + item.w / 2 - centerX, cy = item.y + item.h / 2 - centerY
          return containFurniture({ ...item, x: centerX - cy - item.w / 2, y: centerY + cx - item.h / 2, rotation: item.rotation === 90 ? 0 : 90 }, rotatedRoom)
        }
        if (item.kind === 'opening' && item.room_id === selected.room_id) return { ...item, side: rotatedSide(item.side), offset: item.side === 'east' || item.side === 'west' ? 1 - item.offset : item.offset }
        return item
      }))
    } else setItems(prev => prev.map(item => item.id === selected.id && boxKind(item) ? { ...item, rotation: item.rotation === 90 ? 0 : 90 } as FloorPlanItem : item))
    setDirty(true)
  }
  const updateOpening = (patch: Partial<Extract<FloorPlanItem, { kind: 'opening' }>>) => {
    if (!selectedOpening) return
    setItems(prev => prev.map(item => item.id === selectedOpening.id && item.kind === 'opening' ? { ...item, ...patch } : item)); setDirty(true)
  }
  const updateStairDirection = (direction: 'up' | 'down') => {
    if (!selected || selected.kind !== 'feature' || selected.feature !== 'stairs') return
    setItems(prev => prev.map(item => item.id === selected.id && item.kind === 'feature' && item.feature === 'stairs' ? { ...item, direction } : item)); setDirty(true)
  }
  const nudgeSelected = (event: KeyboardEvent<SVGSVGElement>) => {
    const item = items.find(shape => shape.id === selectedId)
    if (!item || item.kind === 'opening') return
    const step = event.shiftKey ? 5 : 25
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    const move = moves[event.key]
    if (!move) return
    event.preventDefault()
    const moved = { ...item, x: bound(item.x + move[0], 0, W - item.w), y: bound(item.y + move[1], 0, H - item.h) } as Exclude<FloorPlanItem, { kind: 'opening' }>
    const deltaX = moved.x - item.x, deltaY = moved.y - item.y
    const host = furnitureKind(item) ? items.find((shape): shape is Extract<FloorPlanItem, { kind: 'room' }> => roomKind(shape) && shape.room_id === item.room_id) : undefined
    setItems(items.map(shape => {
      if (shape.id === item.id && host && furnitureKind(item)) return containFurniture(moved as Extract<FloorPlanItem, { kind: 'furniture' }>, host)
      if (shape.id === item.id) return moved
      if (roomKind(item) && furnitureKind(shape) && shape.room_id === item.room_id) return containFurniture({ ...shape, x: shape.x + deltaX, y: shape.y + deltaY }, moved as Extract<FloorPlanItem, { kind: 'room' }>)
      return shape
    }))
    setDirty(true)
  }
  const onSelectItem = (item: FloorPlanItem) => { chooseItem(item) }
  const save = async () => {
    setActionError('')
    try { await onSave(items, sourcePath, planScaleX, planScaleY); setDirty(false) }
    catch (cause) { setActionError(cause instanceof Error ? cause.message : 'Could not save the draft.') }
  }
  const publish = async () => {
    setActionError('')
    try { await onSave(items, sourcePath, planScaleX, planScaleY); await onPublish(items); setDirty(false) }
    catch (cause) { setActionError(cause instanceof Error ? cause.message : 'Could not publish the floor plan.') }
  }
  const handleEditorKey = (event: KeyboardEvent<HTMLElement>) => {
    const target = event.target as HTMLElement
    const inField = target.closest('input, textarea, select, [contenteditable="true"]')
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's' && !inField) {
      event.preventDefault(); if (dirty && !busy) void save(); return
    }
    if (inField) return
    if (event.key === 'Escape') { setSelectedId(''); if (maximized) setMaximized(false); return }
    if (!target.closest('.floor-plan-svg') || !selectedId) return
    if (event.key.toLowerCase() === 'r') { event.preventDefault(); rotateSelected() }
    else if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); removeSelected() }
  }

  return <section className={cx('floor-plan-editor', maximized && 'is-maximized')} aria-label={`Edit ${floor.name} floor plan`} onKeyDown={preview ? undefined : handleEditorKey}>
    <header><div><p>Draft editor · {building.name} · {floor.name}</p><h3>Build the floor plan</h3></div><div className="floor-plan-editor-header-actions"><span className={cx('floor-plan-publish-state', hasPublished && 'is-published')}>{hasPublished ? 'Published layout exists' : 'Not published'}</span><Button variant="outline" className="bd-btn is-sm floor-plan-maximize" aria-label={maximized ? 'Exit expanded floor plan editor' : 'Expand floor plan editor'} title={maximized ? 'Exit expanded view (Esc)' : 'Expand editing view'} onClick={() => setMaximized(value => !value)}>{maximized ? <ArrowsIn size={15} /> : <ArrowsOut size={15} />}{maximized ? 'Minimize view' : 'Maximize view'}</Button></div></header>
    <div className="floor-plan-editor-toolbar" role="toolbar" aria-label="Floor plan tools">
      <div className="floor-plan-zoom-controls"><Button variant="outline" className="bd-btn is-sm" aria-label="Zoom out" disabled={planZoom <= .65} onClick={() => adjustZoom(-.15)}>−</Button><span>{Math.round(planZoom * 100)}%</span><Button variant="outline" className="bd-btn is-sm" aria-label="Zoom in" disabled={planZoom >= 2.2} onClick={() => adjustZoom(.15)}>+</Button><Button variant="outline" className="bd-btn is-sm" onClick={() => setPlanZoom(1)}>Fit plan</Button></div>
      <div className="floor-plan-toolbar-actions">
        {!preview && <><label className="floor-plan-import"><ImageSquare size={15} /><span>{uploadingPlan ? 'Uploading…' : sourcePath ? 'Replace image' : 'Add image'}</span><input type="file" accept="image/png,image/jpeg,image/webp" disabled={uploadingPlan} onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void importPlanImage(file) }} /></label>
          <Button variant="outline" className="bd-btn is-sm" disabled={!sourceUrl || detectingRooms} title={!sourceUrl ? 'Add an image first' : undefined} onClick={() => void detectRooms()}><MagicWand size={15} />{detectingRooms ? 'Reading…' : 'Detect rooms'}</Button>
          {sourcePath && <button type="button" className="floor-plan-icon-btn" aria-label="Remove guide image" title="Remove guide image" onClick={() => { setSourcePath(null); setDirty(true) }}><Trash size={15} /></button>}
          <details className="floor-plan-shortcuts"><summary aria-label="Keyboard shortcuts" title="Keyboard shortcuts"><Question size={16} /></summary><p><span><kbd>Tab</kbd> focus</span><span><kbd>Arrows</kbd> move</span><span><kbd>Shift</kbd> + arrows fine</span><span><kbd>R</kbd> rotate</span><span><kbd>Delete</kbd> remove</span><span><kbd>Ctrl/Cmd+S</kbd> save</span></p></details></>}
        <Button variant="outline" className="bd-btn is-sm" onClick={() => setToolsCollapsed(value => !value)}>{toolsCollapsed ? 'Show panel' : 'Hide panel'}</Button>
      </div>
    </div>
    {detectionMessage && !reviewRegions && <p className="floor-plan-detection-result" role="status">{detectionMessage}</p>}
    {reviewRegions && <section className="floor-plan-review-step" aria-label="Review detected areas">
      <header><strong>Review detected areas</strong><span>{matchedDetectionCount} of {reviewRegions.length} assigned</span></header>
      <div className="floor-plan-review-progress" role="progressbar" aria-label="Areas assigned" aria-valuemin={0} aria-valuemax={reviewRegions.length} aria-valuenow={matchedDetectionCount}><i style={{ width: `${Math.round(matchedDetectionCount / reviewRegions.length * 100)}%` }} /></div>
      <ul ref={reviewList} aria-label="Detected areas to review">{reviewRegions.map((region, index) => { const reserved = new Set(reviewRegions.filter((_, other) => other !== index).map(item => item.roomId).filter(Boolean)); const choices = unplaced.filter(room => !reserved.has(room.id) || room.id === region.roomId); const isAssigned = !!(region.roomId || region.spaceType); const hint = region.label && String(region.confidence) !== 'none' ? region.label : ''; return <li key={`${index}-${region.x}-${region.y}`} className={cx(isAssigned ? 'is-matched' : 'is-unmatched', selectedReviewIndex === index && 'is-selected')} onClick={() => setSelectedReviewIndex(index)}>
        <b><i />Area {index + 1}{hint && <small>{hint}</small>}</b>
        <select value={region.spaceType ? `space:${region.spaceType}` : region.roomId ? `room:${region.roomId}` : ''} onChange={event => updateDetectionMatch(index, event.target.value)} onFocus={() => setSelectedReviewIndex(index)} aria-label={`Assign detected area ${index + 1}`}><option value="">Unassigned</option><optgroup label="Rooms">{choices.map(room => <option key={room.id} value={`room:${room.id}`}>{room.code} · {room.name}</option>)}</optgroup><optgroup label="Non-bookable space"><option value="space:storage">Storage room</option><option value="space:office">Office</option></optgroup></select>
        {region.spaceType && <input className="floor-plan-space-name" value={region.spaceLabel ?? region.label} maxLength={80} onChange={event => updateDetectionSpaceLabel(index, event.target.value)} onFocus={() => setSelectedReviewIndex(index)} aria-label={`Name new ${region.spaceType} space`} placeholder={region.spaceType === 'storage' ? 'Storage room name' : 'Office name'} />}
        <button type="button" className="floor-plan-icon-btn is-danger" aria-label={`Remove detected area ${index + 1}`} title="Remove area" onClick={event => { event.stopPropagation(); removeDetectedArea(index) }}><Trash size={15} /></button>
      </li> })}</ul>
      <footer><Button variant="outline" className="bd-btn is-sm" onClick={() => setReviewRegions(null)}>Cancel</Button><Button className="bd-btn is-sm" disabled={!matchedDetectionCount} onClick={applyDetections}>Apply assignments</Button></footer>
    </section>}
    <div className={cx('floor-plan-editor-workspace', toolsCollapsed && 'is-tools-collapsed')}>
      <div className="floor-plan-canvas is-editable">
        <FloorPlanScene items={items} rooms={activeRooms} editable={!preview} selectedId={selectedId} backgroundImage={sourceUrl || undefined} reviewRegions={reviewRegions ?? []} selectedReviewIndex={selectedReviewIndex} onSelectReviewRegion={setSelectedReviewIndex} onRemoveReviewRegion={removeDetectedArea} zoom={planZoom} svgRef={svg}
          onSelectItem={onSelectItem} onStartDrag={preview ? undefined : onStartDrag} onCanvasClick={() => setSelectedId('')}
          onCanvasKeyDown={preview ? undefined : nudgeSelected} onPointerMove={preview ? undefined : movePointer} onPointerUp={preview ? undefined : finishDrag} onPointerCancel={preview ? undefined : finishDrag}
          onChooseRoom={roomId => { setActiveRoomId(roomId); const shape = roomItems.find(item => item.room_id === roomId); if (shape) setSelectedId(shape.id) }} />
      </div>
      {!toolsCollapsed && <aside className="floor-plan-room-tray floor-plan-palette" aria-label="Floor plan tools">
        {!preview && selected && <section className="floor-plan-inspector" aria-label="Selected element properties">
          <div className="floor-plan-inspector-heading"><h4>{selected.kind === 'opening' ? selected.opening : selected.kind === 'feature' ? selected.feature === 'storage' || selected.feature === 'office' ? selected.label : selected.feature : selected.kind === 'furniture' ? selected.furniture.replaceAll('_', ' ') : selected.kind === 'wall' ? 'Wall' : activeRooms.find(room => room.id === selected.room_id)?.code ?? 'Room'}</h4><button type="button" className="floor-plan-inspector-close" onClick={() => setSelectedId('')} aria-label="Close properties">×</button></div>
          <div className="floor-plan-inspector-actions">{selected.kind !== 'room' && <Button variant="outline" className="bd-btn is-sm" onClick={duplicateSelected}><Copy size={14} />Duplicate</Button>}<Button variant="outline" className="bd-btn is-sm" onClick={rotateSelected}><ArrowClockwise size={14} />Rotate 90°</Button><button type="button" className="floor-plan-delete" onClick={removeSelected} aria-label="Remove selected element"><Trash size={15} />Remove</button></div>
          {selectedOpening && <><label>Wall<select value={selectedOpening.side} onChange={event => updateOpening({ side: event.target.value as typeof selectedOpening.side })}><option value="north">North</option><option value="east">East</option><option value="south">South</option><option value="west">West</option></select></label><label>Position along wall<input type="range" min="0.1" max="0.9" step="0.05" value={selectedOpening.offset} onChange={event => updateOpening({ offset: Number(event.target.value) })} /></label><label>Opening width<input type="range" min="30" max="160" step="5" value={selectedOpening.span} onChange={event => updateOpening({ span: Number(event.target.value) })} /></label>{selectedOpening.opening === 'door' && <label>Swing<select value={selectedOpening.swing} onChange={event => updateOpening({ swing: event.target.value as 'left' | 'right' })}><option value="left">Left hinge</option><option value="right">Right hinge</option></select></label>}</>}
          {selected.kind === 'feature' && selected.feature === 'stairs' && <label>Direction<select value={selected.direction ?? 'up'} onChange={event => updateStairDirection(event.target.value as 'up' | 'down')}><option value="up">Up</option><option value="down">Down</option></select></label>}
          {selected.kind === 'feature' && (selected.feature === 'storage' || selected.feature === 'office') && <label>Space name<input value={selected.label} maxLength={80} onChange={event => updateSpaceLabel(selected.id, event.target.value)} /></label>}
          {selected.kind === 'room' && effectiveScaleX && effectiveScaleY && <p className="floor-plan-scale-note">Approx. {((selected.rotation === 90 ? selected.h : selected.w) * effectiveScaleX).toFixed(2)} m × {((selected.rotation === 90 ? selected.w : selected.h) * effectiveScaleY).toFixed(2)} m</p>}
        </section>}
        <div className="floor-plan-tabs" role="tablist" aria-label="Floor plan panels">
          <button type="button" role="tab" id="fp-tab-rooms" aria-selected={panelTab === 'rooms'} aria-controls="fp-panel-rooms" className={panelTab === 'rooms' ? 'is-active' : ''} onClick={() => setPanelTab('rooms')}>Rooms{unplaced.length > 0 && <small>{unplaced.length}</small>}</button>
          <button type="button" role="tab" id="fp-tab-structure" aria-selected={panelTab === 'structure'} aria-controls="fp-panel-structure" className={panelTab === 'structure' ? 'is-active' : ''} onClick={() => setPanelTab('structure')}>Structure</button>
          <button type="button" role="tab" id="fp-tab-furniture" aria-selected={panelTab === 'furniture'} aria-controls="fp-panel-furniture" className={panelTab === 'furniture' ? 'is-active' : ''} onClick={() => setPanelTab('furniture')}>Furniture</button>
        </div>
        <div className="floor-plan-tab-body" role="tabpanel" id={`fp-panel-${panelTab}`} aria-labelledby={`fp-tab-${panelTab}`}>
          {panelTab === 'rooms' && <>{unplaced.length > 5 && <input className="floor-plan-room-search" value={roomSearch} onChange={event => setRoomSearch(event.target.value)} placeholder="Search rooms" aria-label="Search rooms to place" />}{unplaced.length ? visibleUnplaced.length ? <ul className="floor-plan-room-list">{visibleUnplaced.map(room => <li key={room.id}><span><strong>{room.code}</strong><small>{room.name}</small></span><button type="button" onClick={() => addRoom(room)} aria-label={`Add ${room.code} to floor plan`}><Plus size={16} /></button></li>)}</ul> : <p className="floor-plan-tray-empty">No rooms match.</p> : <p className="floor-plan-tray-empty"><Check size={15} />All rooms placed</p>}</>}
          {panelTab === 'structure' && <><div className="floor-plan-palette-grid"><button type="button" onClick={addWall}>Wall</button><button type="button" onClick={() => addFeature('corridor')}>Corridor</button><button type="button" onClick={() => addFeature('stairs')}>Stairs</button><button type="button" onClick={() => addFeature('entrance')}>Entrance</button><button type="button" onClick={() => addFeature('elevator')}>Elevator</button><button type="button" onClick={() => addFeature('restroom')}>Restroom</button><button type="button" onClick={() => addFeature('storage')}>Storage room</button><button type="button" onClick={() => addFeature('office')}>Office</button><button type="button" disabled={!activeRoomItem} title={!activeRoomItem ? 'Select a room first' : undefined} onClick={() => addOpening('door')}>Door</button><button type="button" disabled={!activeRoomItem} title={!activeRoomItem ? 'Select a room first' : undefined} onClick={() => addOpening('window')}>Window</button></div>{placedStructures.length > 0 && <ul className="floor-plan-object-list" aria-label="Placed structural elements">{placedStructures.map(item => <li key={item.id}><button type="button" className={selectedId === item.id ? 'is-selected' : ''} onClick={() => chooseItem(item)}><span>{item.kind === 'wall' ? 'Wall' : item.feature}</span></button></li>)}</ul>}</>}
          {panelTab === 'furniture' && <>{!activeRoomItem && <p className="floor-plan-tray-empty">Select a room first.</p>}<div className="floor-plan-palette-grid">{(['desk', 'chair', 'computer', 'teacher_table', 'whiteboard', 'aircon', 'server_rack'] as const).map(type => <button type="button" disabled={!activeRoomItem} key={type} onClick={() => addFurniture(type)}>{type.replaceAll('_', ' ')}</button>)}</div></>}
        </div>
      </aside>}
    </div>
    <footer className="floor-plan-editor-footer"><div className="floor-plan-editor-save-state"><p>{dirty ? 'Unsaved changes' : draftExists ? 'Draft saved' : 'No saved draft'}</p>{(error || actionError) ? <p role="alert" className="floor-plan-error">{error || actionError}</p> : !publishReady ? <p className="floor-plan-publish-reason">{publishDisabledReason}</p> : null}</div>
      <div><Button variant="outline" disabled={busy} onClick={() => { setPreview(!preview); setSelectedId('') }}>{preview ? 'Return to editor' : 'Preview'}</Button><Button variant="outline" disabled={busy || !dirty} onClick={() => void save()}>Save draft</Button><Button disabled={busy || dirty || !draftExists || !publishReady} title={publishDisabledReason || undefined} onClick={() => void publish()}>{busy ? 'Saving…' : 'Publish plan'}</Button></div>
    </footer>
  </section>
}
