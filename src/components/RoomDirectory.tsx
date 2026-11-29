import { useEffect, useRef, useState } from 'react'
import { CaretRight, CheckCircle, Clock, MinusCircle, X } from '@phosphor-icons/react'
import type { Building, Floor, Room } from '../hooks/useStaffData'
import { KIND, isRoomFree, label, overlaps, roomDisplayName, roomTypeLabel, toMin, type Busy, type DayRoom } from '../lib/roomDay'
import { fmtTime } from '../lib/format'
import { Button, cx } from './ui'

type Availability = 'available' | 'approval' | 'pending' | 'occupied' | 'unavailable' | 'closed' | 'past' | 'time'

export interface DirectoryRoom {
  room: Room
  building: Building
  floor?: Floor
  status: Availability
  blocks: Busy[]
}

const statusLabel: Record<Availability, string> = {
  available: 'Available', approval: 'Approval required', pending: 'Pending approval', occupied: 'Occupied',
  unavailable: 'Unavailable', closed: 'Outside opening hours', past: 'Time has passed', time: 'Choose a time',
}

export function roomAvailability(dayRoom: DayRoom | undefined, blocks: Busy[], from: number, to: number, nowMin: number): Availability {
  if (!dayRoom?.available) return 'unavailable'
  if (!(from < to)) return 'time'
  if (from < nowMin) return 'past'
  if (from < toMin(dayRoom.opens_at) || to > toMin(dayRoom.closes_at)) return 'closed'
  if (isRoomFree(dayRoom, blocks, from, to, nowMin)) return dayRoom.needs_approval ? 'approval' : 'available'
  const conflicting = blocks.filter(block => overlaps(block, from, to))
  return conflicting.every(block => block.status === 'pending' || block.status === 'provisional') ? 'pending' : 'occupied'
}

export const canReserve = (status: Availability) => status === 'available' || status === 'approval'
const floorName = (entry: DirectoryRoom) => entry.floor?.name ?? `Floor ${entry.room.floor}`

function AvailabilityLabel({ status }: { status: Availability }) {
  const Icon = status === 'available' ? CheckCircle : status === 'approval' || status === 'pending' ? Clock : MinusCircle
  return <span className={cx('directory-status', `is-${status}`)}><Icon size={15} aria-hidden="true" />{statusLabel[status]}</span>
}

export function FloorDirectory({ buildings, floors, entries, onChooseFloor, onChooseRoom }: {
  buildings: Building[]; floors: Floor[]; entries: DirectoryRoom[]
  onChooseFloor: (floor: Floor) => void; onChooseRoom: (id: string) => void
}) {
  const byFloor = new Map<string, DirectoryRoom[]>()
  const withoutFloor: DirectoryRoom[] = []
  for (const entry of entries) {
    if (!entry.floor) withoutFloor.push(entry)
    else {
      const peers = byFloor.get(entry.floor.id) ?? []
      peers.push(entry)
      byFloor.set(entry.floor.id, peers)
    }
  }
  if (!entries.length) return <div className="directory-empty"><h2>No rooms match</h2><p>Try a different building, floor, or room filter.</p></div>
  return <section className="directory-panel" aria-labelledby="floor-directory-title">
    <div className="directory-panel-head"><h2 id="floor-directory-title">Browse by floor</h2><span>{entries.length} {entries.length === 1 ? 'room' : 'rooms'}</span></div>
    {buildings.map(building => {
      const levels = floors.filter(floor => floor.building_id === building.id && byFloor.has(floor.id))
      if (!levels.length) return null
      return <section className="directory-building" key={building.id}>
        <h3>{building.name}</h3>
        <ul>{levels.map(floor => {
          const rooms = byFloor.get(floor.id) ?? []
          const free = rooms.filter(entry => canReserve(entry.status)).length
          return <li key={floor.id}><button type="button" className="directory-floor" onClick={() => onChooseFloor(floor)}>
            <strong>{floor.name}</strong><span>{rooms.length} {rooms.length === 1 ? 'room' : 'rooms'} · {free} available</span><CaretRight size={16} aria-hidden="true" />
          </button></li>
        })}</ul>
      </section>
    })}
    {withoutFloor.length > 0 && <DirectoryRoomList entries={withoutFloor} title="Other rooms" onChoose={onChooseRoom} />}
  </section>
}

export function DirectoryRoomList({ entries, title, selected, onChoose }: {
  entries: DirectoryRoom[]; title: string; selected?: string; onChoose: (id: string) => void
}) {
  const [visible, setVisible] = useState(8)
  const available = entries.filter(entry => canReserve(entry.status)).length
  return <section className="directory-panel" aria-label={title}>
    <div className="directory-panel-head"><h2>{title}</h2><span>{entries.length} {entries.length === 1 ? 'room' : 'rooms'} · {available} available</span></div>
    {entries.length ? <ul className="directory-room-list">{entries.slice(0, visible).map(entry => {
      const { room, building, status } = entry
      const name = roomDisplayName(room)
      return <li key={room.id}><button type="button" className="directory-room" aria-pressed={selected === room.id} onClick={() => onChoose(room.id)}>
        <span className="directory-room-name"><strong>{room.code}</strong>{name && <span>{name}</span>}</span>
        <span className="directory-room-meta">{building.name} · {floorName(entry)}<br /><span className="directory-room-type">{roomTypeLabel(room.room_type)}</span> · {room.capacity} seats</span>
        <AvailabilityLabel status={status} /><CaretRight size={16} aria-hidden="true" />
      </button></li>
    })}</ul> : <div className="directory-empty"><p>Try a different building, floor, or room filter.</p></div>}
    {entries.length > visible && <button type="button" className="book-link directory-more" onClick={() => setVisible(n => n + 8)}>Show more rooms</button>}
  </section>
}

export function DirectoryRoomDetails({ entry, range, inspectedBlock, onClose, onReserve }: {
  entry: DirectoryRoom; range?: string; inspectedBlock?: Busy; onClose: () => void; onReserve: () => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const { room, building, blocks, status } = entry
  const name = roomDisplayName(room)
  useEffect(() => { heading.current?.focus() }, [room.id, inspectedBlock])
  return <aside className="directory-panel directory-details" aria-label="Room details">
    <div className="directory-details-head">
      <div><p>{building.name} · {floorName(entry)}</p><h2 ref={heading} tabIndex={-1}>{room.code}</h2>{name && <p>{name}</p>}</div>
      <button type="button" className="directory-close" aria-label="Close room details" onClick={onClose}><X size={20} aria-hidden="true" /></button>
    </div>
    <dl>
      <div><dt>Room type</dt><dd className="directory-room-type">{roomTypeLabel(room.room_type)}</dd></div>
      <div><dt>Capacity</dt><dd>{room.capacity} seats</dd></div>
      <div><dt>Equipment</dt><dd>{room.equipment.join(', ') || 'None listed'}</dd></div>
      <div><dt>Wheelchair accessibility</dt><dd>{room.accessible ? 'Accessible' : 'Not listed'}</dd></div>
    </dl>
    <div className="directory-detail-slot"><h3>Selected time</h3>{range && <p>{range}</p>}<AvailabilityLabel status={status} />
      {status === 'closed' && <p>Building hours {label(toMin(building.opens_at))} – {label(toMin(building.closes_at))}</p>}
    </div>
    {canReserve(status) && <Button type="button" onClick={onReserve}>{status === 'approval' ? 'Request approval' : 'Reserve room'}</Button>}
    {inspectedBlock && <div className="directory-detail-slot"><h3>Reservation on the timeline</h3><Reservation block={inspectedBlock} /></div>}
    {blocks.length > 0 && <details className="directory-schedule"><summary>Reservations on this day</summary><ul>
      {blocks.map(block => <li key={`${block.starts}-${block.ends}`}>
        <Reservation block={block} />
      </li>)}
    </ul></details>}
  </aside>
}

function Reservation({ block }: { block: Busy }) {
  return <><strong>{block.mine && block.title ? block.title : KIND[block.kind]}</strong>
    <span>{fmtTime(new Date(block.starts))} – {fmtTime(new Date(block.ends))}{block.status === 'pending' || block.status === 'provisional' ? ' · Pending approval' : ''}</span></>
}
