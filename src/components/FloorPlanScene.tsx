import type { KeyboardEvent, PointerEvent, Ref } from 'react'
import type { DirectoryRoom } from './RoomDirectory'
import type { FloorPlanItem, Room } from '../hooks/useStaffData'
import { cx as classNames } from './ui'

const W = 1000, H = 600
type BoxItem = Exclude<FloorPlanItem, { kind: 'opening' }>
type RoomShape = Extract<FloorPlanItem, { kind: 'room' }>
type Edge = { axis: 'x' | 'y'; line: number; from: number; to: number }
const roomShape = (items: FloorPlanItem[]) => new Map(items.filter((item): item is RoomShape => item.kind === 'room').map(item => [item.room_id, item]))
const roomBounds = (item: RoomShape) => item.rotation === 90
  ? { x: item.x + (item.w - item.h) / 2, y: item.y + (item.h - item.w) / 2, w: item.h, h: item.w }
  : { x: item.x, y: item.y, w: item.w, h: item.h }
const boxBounds = (item: BoxItem) => ({ x: item.x, y: item.y, w: item.w, h: item.h })
const fillFor = (room: Room) => {
  const type = room.room_type.toLowerCase()
  if (type.includes('lab')) return '#EEF1FA'
  if (type.includes('utility') || type.includes('storage')) return '#F2F0E9'
  return '#F0F5F1'
}
const statusFor = (entry?: DirectoryRoom) => !entry ? 'is-neutral'
  : entry.status === 'available' || entry.status === 'approval' ? 'is-available'
    : entry.status === 'occupied' || entry.status === 'pending' ? 'is-booked' : 'is-unavailable'
const statusColor = (entry?: DirectoryRoom) => !entry ? '#758294'
  : entry.status === 'available' ? '#22865A' : entry.status === 'approval' ? '#A17A24'
    : entry.status === 'occupied' || entry.status === 'pending' ? '#64748B' : '#B45353'

function visibleRoomEdges(items: FloorPlanItem[]) {
  const shapes = roomShape(items)
  const groups = new Map<string, Edge[]>()
  for (const shape of shapes.values()) {
    const b = roomBounds(shape)
    const edges: Edge[] = [
      { axis: 'x', line: b.y, from: b.x, to: b.x + b.w }, { axis: 'x', line: b.y + b.h, from: b.x, to: b.x + b.w },
      { axis: 'y', line: b.x, from: b.y, to: b.y + b.h }, { axis: 'y', line: b.x + b.w, from: b.y, to: b.y + b.h },
    ]
    for (const edge of edges) {
      const key = `${edge.axis}:${Math.round(edge.line * 100) / 100}`
      groups.set(key, [...(groups.get(key) ?? []), edge])
    }
  }
  const openings = items.filter((item): item is Extract<FloorPlanItem, { kind: 'opening' }> => item.kind === 'opening')
  const lines: Edge[] = []
  for (const [key, segments] of groups) {
    const [axis, rawLine] = key.split(':') as ['x' | 'y', string]
    const line = Number(rawLine), cuts = new Set<number>(segments.flatMap(segment => [segment.from, segment.to]))
    const gaps = openings.flatMap(opening => {
      const host = shapes.get(opening.room_id)
      if (!host) return []
      const b = roomBounds(host)
      let side = opening.side, offset = opening.offset
      if (host.rotation === 90) {
        side = ({ north: 'east', east: 'south', south: 'west', west: 'north' } as const)[side]
        if (opening.side === 'east' || opening.side === 'west') offset = 1 - offset
      }
      const alongX = side === 'north' || side === 'south'
      const sideLine = side === 'north' ? b.y : side === 'south' ? b.y + b.h : side === 'west' ? b.x : b.x + b.w
      if ((alongX ? 'x' : 'y') !== axis || Math.abs(sideLine - line) > .1) return []
      const from = alongX ? b.x : b.y, length = alongX ? b.w : b.h, center = from + length * offset
      const span = Math.min(opening.span, length * .8)
      cuts.add(center - span / 2); cuts.add(center + span / 2)
      return [{ from: center - span / 2, to: center + span / 2 }]
    })
    const points = [...cuts].sort((a, b) => a - b)
    for (let i = 0; i < points.length - 1; i++) {
      const from = points[i], to = points[i + 1], mid = (from + to) / 2
      const covered = segments.some(segment => mid >= segment.from && mid <= segment.to)
      const opened = gaps.some(gap => mid > gap.from && mid < gap.to)
      if (covered && !opened && to - from > .2) lines.push({ axis, line, from, to })
    }
  }
  return lines
}

function DoorWindow({ item, room }: { item: Extract<FloorPlanItem, { kind: 'opening' }>; room: RoomShape }) {
  const b = roomBounds(room)
  let side = item.side, offset = item.offset
  if (room.rotation === 90) {
    side = ({ north: 'east', east: 'south', south: 'west', west: 'north' } as const)[side]
    if (item.side === 'east' || item.side === 'west') offset = 1 - offset
  }
  const horizontal = side === 'north' || side === 'south'
  const line = side === 'north' ? b.y : side === 'south' ? b.y + b.h : side === 'west' ? b.x : b.x + b.w
  const from = horizontal ? b.x : b.y, length = horizontal ? b.w : b.h, span = Math.min(item.span, length * .8)
  const center = from + length * offset, start = center - span / 2, end = center + span / 2
  if (item.opening === 'window') return <g key={item.id} aria-label="Window">
    {horizontal ? <>
      <line x1={start} x2={end} y1={line} y2={line} stroke="#F7FAF9" strokeWidth="11" />
      <line x1={start} x2={end} y1={line - 3} y2={line - 3} stroke="#718BA1" strokeWidth="2" />
      <line x1={start} x2={end} y1={line + 3} y2={line + 3} stroke="#718BA1" strokeWidth="2" />
    </> : <>
      <line x1={line} x2={line} y1={start} y2={end} stroke="#F7FAF9" strokeWidth="11" />
      <line x1={line - 3} x2={line - 3} y1={start} y2={end} stroke="#718BA1" strokeWidth="2" />
      <line x1={line + 3} x2={line + 3} y1={start} y2={end} stroke="#718BA1" strokeWidth="2" />
    </>}
  </g>
  const inward = side === 'north' ? 1 : side === 'south' ? -1 : side === 'west' ? 1 : -1
  const hinge = item.swing === 'left' ? start : end, free = item.swing === 'left' ? end : start
  const dx = horizontal ? 0 : inward * span, dy = horizontal ? inward * span : 0
  const arc = horizontal
    ? `M ${hinge} ${line + dy} A ${span} ${span} 0 0 ${item.swing === 'left' ? 1 : 0} ${free} ${line}`
    : `M ${line + dx} ${hinge} A ${span} ${span} 0 0 ${item.swing === 'left' ? 0 : 1} ${line} ${free}`
  return <g key={item.id} aria-label="Door">
    {horizontal ? <line x1={hinge} y1={line} x2={hinge + dx} y2={line + dy} stroke="#34445A" strokeWidth="3" />
      : <line x1={line} y1={hinge} x2={line + dx} y2={hinge + dy} stroke="#34445A" strokeWidth="3" />}
    <path d={arc} fill="none" stroke="#61758B" strokeWidth="1.6" strokeDasharray="3 2" />
  </g>
}

function RoomSymbol({ item, room, entry, selected, editable, onChoose, onStartDrag }: {
  item: RoomShape; room: Room; entry?: DirectoryRoom; selected: boolean; editable: boolean
  onChoose?: (id: string) => void; onStartDrag?: (event: PointerEvent<SVGGElement>, item: FloorPlanItem, mode: 'move' | 'resize') => void
}) {
  const b = roomBounds(item), label = room.code
  const click = (event: React.MouseEvent<SVGGElement>) => { event.stopPropagation(); onChoose?.(room.id) }
  const pointerDown = (event: PointerEvent<SVGGElement>) => { event.stopPropagation(); onStartDrag?.(event, item, 'move') }
  return <g key={item.id} className={classNames('fp-room', statusFor(entry), selected && 'is-selected', editable && 'is-editable')}
    role={editable ? 'group' : 'button'} tabIndex={0} aria-label={`${room.code}, ${room.name}${entry ? `, ${entry.status}` : ''}`}
    onClick={!editable ? click : undefined} onPointerDown={editable ? pointerDown : undefined} onFocus={editable ? () => onChoose?.(room.id) : undefined}>
    <title>{room.code} · {room.name}{entry ? ` · ${entry.status}` : ''}</title>
    <rect className="fp-room-floor" x={b.x} y={b.y} width={b.w} height={b.h} rx="1.5" fill={fillFor(room)} />
    {!editable && <g className="fp-status-dot"><circle cx={b.x + b.w - 14} cy={b.y + 15} r="4.5" fill={statusColor(entry)} /><title>{entry ? entry.status : 'Room'}</title></g>}
    <text className="fp-room-label" x={b.x + b.w / 2} y={b.y + b.h / 2} textAnchor="middle" dominantBaseline="central">{label}</text>
    {editable && selected && <rect className="fp-selection" x={b.x - 2} y={b.y - 2} width={b.w + 4} height={b.h + 4} rx="2" />}
    {editable && selected && <g className="fp-resize-handle" role="button" tabIndex={0} aria-label={`Resize ${label}`} onPointerDown={event => { event.stopPropagation(); onStartDrag?.(event, item, 'resize') }}>
      <rect x={b.x + b.w - 8} y={b.y + b.h - 8} width="16" height="16" rx="2" />
    </g>}
  </g>
}

function BoxSymbol({ item, selected, editable, onSelect, onStartDrag }: {
  item: BoxItem; selected: boolean; editable: boolean; onSelect?: (item: FloorPlanItem) => void
  onStartDrag?: (event: PointerEvent<SVGGElement>, item: FloorPlanItem, mode: 'move' | 'resize') => void
}) {
  const b = boxBounds(item), cx = b.x + b.w / 2, cy = b.y + b.h / 2
  const rotate = item.rotation && item.kind !== 'wall' ? `rotate(${item.rotation} ${cx} ${cy})` : undefined
  const feature = item.kind === 'feature' ? item.feature : item.kind === 'furniture' ? item.furniture : item.kind
  const click = (event: React.MouseEvent<SVGGElement>) => { event.stopPropagation(); onSelect?.(item) }
  const pointerDown = (event: PointerEvent<SVGGElement>) => { event.stopPropagation(); onStartDrag?.(event, item, 'move') }
  return <g key={item.id} className={classNames('fp-symbol', `is-${feature}`, selected && 'is-selected', editable && 'is-editable')}
    transform={rotate} role={editable ? 'group' : undefined} tabIndex={editable ? 0 : undefined}
    aria-label={feature} onClick={editable ? click : undefined} onPointerDown={editable ? pointerDown : undefined} onFocus={editable ? () => onSelect?.(item) : undefined}>
    <title>{feature.replaceAll('_', ' ')}</title>
    {item.kind === 'feature' && item.feature === 'corridor' && <g>
      <rect x={item.x} y={item.y} width={item.w} height={item.h} rx="2" />
      {item.w >= item.h ? <><line x1={item.x + 12} x2={item.x + item.w - 12} y1={cy} y2={cy} /><path d={`M ${item.x + item.w - 22} ${cy - 6} l 8 6 -8 6`} /></>
        : <><line x1={cx} x2={cx} y1={item.y + 12} y2={item.y + item.h - 12} /><path d={`M ${cx - 6} ${item.y + 24} l 6 -8 6 8`} /></>}
      <text x={cx} y={cy - 8} textAnchor="middle">CORRIDOR</text>
    </g>}
    {item.kind === 'feature' && item.feature === 'stairs' && <g>
      <rect className="fp-stair-outer" x={item.x} y={item.y} width={item.w} height={item.h} rx="2" />
      <rect className="fp-stair-landing" x={item.x + 5} y={item.y + 5} width={item.w - 10} height={Math.max(18, item.h * .18)} />
      {Array.from({ length: 6 }, (_, i) => <line key={i} x1={item.x + 7} x2={item.x + item.w - 7} y1={item.y + item.h * .3 + i * item.h * .09} y2={item.y + item.h * .3 + i * item.h * .09} />)}
      <line className="fp-up-arrow" x1={cx} x2={cx} y1={item.direction === 'down' ? item.y + item.h * .42 : item.y + item.h - 15} y2={item.direction === 'down' ? item.y + item.h - 15 : item.y + item.h * .42} markerEnd="url(#fp-arrow)" />
      <text x={cx + 12} y={item.y + item.h * .65}>{item.direction === 'down' ? 'DOWN' : 'UP'}</text>
    </g>}
    {item.kind === 'feature' && item.feature === 'entrance' && <g>
      <line x1={item.x + item.w * .15} x2={item.x + item.w * .85} y1={item.y + item.h * .25} y2={item.y + item.h * .25} />
      <line x1={cx} x2={cx} y1={item.y + item.h * .25} y2={item.y + item.h * .85} />
      <path d={`M ${item.x + item.w * .15} ${item.y + item.h * .25} A ${item.w * .35} ${item.h * .55} 0 0 1 ${cx} ${item.y + item.h * .85} M ${cx} ${item.y + item.h * .85} A ${item.w * .35} ${item.h * .55} 0 0 0 ${item.x + item.w * .85} ${item.y + item.h * .25}`} />
      <text x={cx} y={item.y + item.h} textAnchor="middle">ENTRY</text>
    </g>}
    {item.kind === 'feature' && (item.feature === 'storage' || item.feature === 'office') && <g>
      <rect x={item.x} y={item.y} width={item.w} height={item.h} rx="3" />
      <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central">{item.label}</text>
    </g>}
    {item.kind === 'feature' && (item.feature === 'elevator' || item.feature === 'restroom') && <g>
      <rect x={item.x + 3} y={item.y + 3} width={item.w - 6} height={item.h - 6} rx="2" />
      {item.feature === 'elevator' ? <><line x1={cx} x2={cx} y1={item.y + 5} y2={item.y + item.h - 5} /><path d={`M ${cx - 12} ${cy} l 4 -5 m -4 5 l 4 5 m 12 -5 l 4 -5 m -4 5 l 4 5`} /></>
        : <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central">WC</text>}
    </g>}
    {item.kind === 'wall' && <line className="fp-wall-standalone" x1={item.x} x2={item.rotation === 90 ? item.x : item.x + item.w} y1={item.y} y2={item.rotation === 90 ? item.y + item.w : item.y} />}
    {item.kind === 'furniture' && <FurnitureGlyph item={item} cx={cx} cy={cy} />}
    {editable && selected && <rect className="fp-selection" x={b.x - 3} y={b.y - 3} width={b.w + 6} height={b.h + 6} rx="2" />}
    {editable && selected && <g className="fp-resize-handle" role="button" tabIndex={0} aria-label={`Resize ${feature.replaceAll('_', ' ')}`} onPointerDown={event => { event.stopPropagation(); onStartDrag?.(event, item, 'resize') }}>
      <rect x={item.kind === 'wall' && item.rotation === 90 ? item.x - 8 : item.kind === 'wall' ? item.x + item.w - 8 : b.x + b.w - 8} y={item.kind === 'wall' && item.rotation === 90 ? item.y + item.w - 8 : item.kind === 'wall' ? item.y - 8 : b.y + b.h - 8} width="16" height="16" rx="2" />
    </g>}
  </g>
}

function FurnitureGlyph({ item, cx, cy }: { item: Extract<FloorPlanItem, { kind: 'furniture' }>; cx: number; cy: number }) {
  const x = item.x, y = item.y, w = item.w, h = item.h
  if (item.furniture === 'chair') return <g><rect x={x + w * .22} y={y + h * .2} width={w * .56} height={h * .54} rx="4" /><path d={`M ${x + w * .3} ${y + h * .76} v ${h * .12} m ${w * .4} 0 v -${h * .12}`} /></g>
  if (item.furniture === 'computer') return <g><rect x={x + w * .18} y={y + h * .1} width={w * .64} height={h * .58} rx="2" /><line x1={cx} x2={cx} y1={y + h * .68} y2={y + h * .82} /><line x1={cx - w * .2} x2={cx + w * .2} y1={y + h * .84} y2={y + h * .84} /></g>
  if (item.furniture === 'whiteboard') return <g><line x1={x + 5} x2={x + w - 5} y1={cy} y2={cy} strokeWidth="5" /><line x1={x + w * .25} x2={x + w * .25} y1={cy + 4} y2={cy + h * .35} /></g>
  if (item.furniture === 'aircon') return <g><rect x={x + 3} y={y + h * .16} width={w - 6} height={h * .62} rx="3" /><path d={`M ${x + w * .2} ${y + h * .65} q ${w * .3} ${h * .24} ${w * .6} 0`} /></g>
  if (item.furniture === 'server_rack') return <g><rect x={x + w * .17} y={y + 2} width={w * .66} height={h - 4} rx="3" />{[.25, .45, .65, .82].map(v => <line key={v} x1={x + w * .25} x2={x + w * .75} y1={y + h * v} y2={y + h * v} />)}</g>
  const tableW = item.furniture === 'teacher_table' ? w * .8 : w * .68
  const tableH = item.furniture === 'desk' ? h * .58 : h * .62
  return <g><rect x={cx - tableW / 2} y={cy - tableH / 2} width={tableW} height={tableH} rx="3" />
    {item.furniture === 'desk' && <><rect x={cx - tableW * .22} y={cy - tableH * .33} width={tableW * .44} height={tableH * .3} rx="2" /><line x1={cx} x2={cx} y1={cy - tableH * .03} y2={cy + tableH * .2} /></>}
    {item.furniture === 'teacher_table' && <><line x1={cx - tableW * .3} x2={cx + tableW * .3} y1={cy} y2={cy} /><line x1={cx} x2={cx} y1={cy - tableH * .3} y2={cy + tableH * .3} /></>}
  </g>
}

function openingGeometry(item: Extract<FloorPlanItem, { kind: 'opening' }>, room: RoomShape) {
  const b = roomBounds(room)
  let side = item.side, offset = item.offset
  if (room.rotation === 90) {
    side = ({ north: 'east', east: 'south', south: 'west', west: 'north' } as const)[side]
    if (item.side === 'east' || item.side === 'west') offset = 1 - offset
  }
  const horizontal = side === 'north' || side === 'south'
  const line = side === 'north' ? b.y : side === 'south' ? b.y + b.h : side === 'west' ? b.x : b.x + b.w
  const from = horizontal ? b.x : b.y, length = horizontal ? b.w : b.h, span = Math.min(item.span, length * .8)
  const center = from + length * offset
  return { side, horizontal, line, span, start: center - span / 2, end: center + span / 2 }
}

export interface FloorPlanSceneProps {
  items: FloorPlanItem[]; rooms: Room[]; entries?: DirectoryRoom[]; selectedId?: string; editable?: boolean; backgroundImage?: string
  reviewRegions?: { x: number; y: number; w: number; h: number; label: string; confidence: string; roomId?: string; spaceType?: 'storage' | 'office' }[]
  selectedReviewIndex?: number; onSelectReviewRegion?: (index: number) => void
  svgRef?: Ref<SVGSVGElement>; onChooseRoom?: (roomId: string) => void; onSelectItem?: (item: FloorPlanItem) => void
  onRemoveReviewRegion?: (index: number) => void
  zoom?: number
  onStartDrag?: (event: PointerEvent<SVGGElement>, item: FloorPlanItem, mode: 'move' | 'resize') => void
  onCanvasClick?: () => void
  onPointerMove?: (event: PointerEvent<SVGSVGElement>) => void
  onPointerUp?: (event: PointerEvent<SVGSVGElement>) => void
  onPointerCancel?: (event: PointerEvent<SVGSVGElement>) => void
  onCanvasKeyDown?: (event: KeyboardEvent<SVGSVGElement>) => void
}

export function FloorPlanScene({ items, rooms, entries = [], selectedId, editable = false, backgroundImage, reviewRegions = [], selectedReviewIndex = -1, onSelectReviewRegion, onRemoveReviewRegion, zoom = 1, svgRef, onChooseRoom, onSelectItem, onStartDrag, onCanvasClick, onPointerMove, onPointerUp, onPointerCancel, onCanvasKeyDown }: FloorPlanSceneProps) {
  const roomsById = new Map(rooms.map(room => [room.id, room]))
  const entriesById = new Map(entries.map(entry => [entry.room.id, entry]))
  const shapes = roomShape(items)
  const edges = visibleRoomEdges(items)
  const openings = items.filter((item): item is Extract<FloorPlanItem, { kind: 'opening' }> => item.kind === 'opening')
  const clickCanvas = (event: React.MouseEvent<SVGSVGElement>) => { if ((event.target as Element).closest('[data-floor-background]')) onCanvasClick?.() }
  const drawItem = (item: FloorPlanItem) => {
    if (item.kind === 'room') {
      const room = roomsById.get(item.room_id)
      if (!room) return null
      return <RoomSymbol key={item.id} item={item} room={room} entry={entriesById.get(room.id)} selected={selectedId === item.id} editable={editable} onChoose={onChooseRoom} onStartDrag={onStartDrag} />
    }
    if (item.kind === 'opening') {
      const room = shapes.get(item.room_id)
      if (!room) return null
      const geometry = openingGeometry(item, room)
      const click = (event: React.MouseEvent<SVGGElement>) => { event.stopPropagation(); onSelectItem?.(item) }
      const pointer = (event: PointerEvent<SVGGElement>) => { event.stopPropagation(); onStartDrag?.(event, item, 'move') }
      return <g key={item.id} className={classNames('fp-opening', `is-${item.opening}`, selectedId === item.id && 'is-selected')} tabIndex={editable ? 0 : undefined} role={editable ? 'group' : undefined} aria-label={item.opening} onClick={editable ? click : undefined} onPointerDown={editable ? pointer : undefined} onFocus={editable ? () => onSelectItem?.(item) : undefined}>
        <title>{item.opening} on {item.side} wall</title>
        {editable && <line className="fp-opening-hit" x1={geometry.horizontal ? geometry.start : geometry.line} y1={geometry.horizontal ? geometry.line : geometry.start} x2={geometry.horizontal ? geometry.end : geometry.line} y2={geometry.horizontal ? geometry.line : geometry.end} />}
        <DoorWindow item={item} room={room} />
        {editable && selectedId === item.id && <circle className="fp-anchor-selected" cx={geometry.horizontal ? geometry.start + geometry.span / 2 : geometry.line} cy={geometry.horizontal ? geometry.line : geometry.start + geometry.span / 2} r="9" />}
      </g>
    }
    return <BoxSymbol key={item.id} item={item as BoxItem} selected={selectedId === item.id} editable={editable} onSelect={onSelectItem} onStartDrag={onStartDrag} />
  }
  const corridors = items.filter(item => item.kind === 'feature' && item.feature === 'corridor')
  const structures = items.filter(item => item.kind === 'feature' && item.feature !== 'corridor')
  const furniture = items.filter(item => item.kind === 'furniture')
  return <svg ref={svgRef} className={classNames('floor-plan-svg', editable && 'is-editable')} style={{ transform: `scale(${zoom})` }} viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Floor plan" tabIndex={editable ? 0 : undefined} onPointerDownCapture={event => { if ((event.target as Element).closest('.fp-room, .fp-symbol, .fp-opening')) event.currentTarget.focus() }} onKeyDown={onCanvasKeyDown} onClick={clickCanvas} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel}>
    <defs>
      <pattern id="fp-grid" width="25" height="25" patternUnits="userSpaceOnUse"><path d="M 25 0 L 0 0 0 25" fill="none" stroke="#DDE4EA" strokeWidth=".8" /></pattern>
      <marker id="fp-arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#53677B" /></marker>
      <filter id="fp-shadow" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="1.5" stdDeviation="1.5" floodColor="#243449" floodOpacity=".12" /></filter>
    </defs>
    <rect data-floor-background x="0" y="0" width={W} height={H} fill="#FBFCFD" />
    {backgroundImage && <image data-floor-background href={backgroundImage} x="0" y="0" width={W} height={H} preserveAspectRatio="none" opacity=".35" />}
    <rect data-floor-background x="0" y="0" width={W} height={H} fill="url(#fp-grid)" />
    {editable && reviewRegions.map((region, index) => <g key={`detected-${index}`} className={classNames('fp-detected-region', region.roomId || region.spaceType ? 'is-matched' : 'is-unmatched', selectedReviewIndex === index && 'is-selected')} aria-label={`Detected area ${index + 1}${region.label ? `: ${region.label}` : ''}`} role="button" tabIndex={0} aria-pressed={selectedReviewIndex === index} onClick={() => onSelectReviewRegion?.(index)} onKeyDown={(event: KeyboardEvent<SVGGElement>) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelectReviewRegion?.(index) } }}>
      <rect x={region.x} y={region.y} width={region.w} height={region.h} />
      {region.label && <text x={region.x + 8} y={region.y + 20}>{region.label}</text>}
      {selectedReviewIndex === index && <g className="fp-detected-remove" role="button" tabIndex={0} aria-label={`Remove detected area ${index + 1}`} onClick={event => { event.stopPropagation(); onRemoveReviewRegion?.(index) }} onKeyDown={(event: KeyboardEvent<SVGGElement>) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); onRemoveReviewRegion?.(index) } }}><circle cx={region.x + region.w - 9} cy={region.y + 9} r="11" /><path d={`M ${region.x + region.w - 13} ${region.y + 5} l 8 8 m 0 -8 l -8 8`} /></g>}
    </g>)}
    {corridors.map(drawItem)}
    {items.filter(item => item.kind === 'room').map(drawItem)}
    {edges.map((edge, i) => <line key={`${edge.axis}-${edge.line}-${edge.from}-${i}`} className="fp-wall" x1={edge.axis === 'x' ? edge.from : edge.line} y1={edge.axis === 'x' ? edge.line : edge.from} x2={edge.axis === 'x' ? edge.to : edge.line} y2={edge.axis === 'x' ? edge.line : edge.to} />)}
    {items.filter(item => item.kind === 'wall').map(drawItem)}
    {openings.map(drawItem)}
    {structures.map(drawItem)}
    {furniture.map(drawItem)}
    {editable && corridors.filter(item => item.id === selectedId).map(drawItem)}
    <g className="fp-compass" aria-label="North"><circle cx="946" cy="46" r="20" /><path d="M 946 60 L 946 32" markerEnd="url(#fp-arrow)" /><text x="946" y="20" textAnchor="middle">N</text></g>
    <g className="fp-scale"><line x1="38" x2="138" y1="566" y2="566" /><line x1="38" x2="38" y1="560" y2="572" /><line x1="138" x2="138" y1="560" y2="572" /><text x="88" y="552" textAnchor="middle">100 plan units</text></g>
  </svg>
}
