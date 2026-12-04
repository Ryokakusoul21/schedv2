import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CalendarDots, CaretDown, CaretLeft, DoorOpen, Export, MagnifyingGlass, MapPin, PencilSimple, Plus, Printer, Stack, TableIcon, Trash, Archive, ArrowCounterClockwise, Buildings as BuildingsIcon, MapTrifold, QrCode } from '@phosphor-icons/react'
import { supabase } from '../lib/supabase'
import { campusError, useBuildingPhotoUrls, useRefreshCampus } from '../hooks/useCampus'
import { useBuildings, useDepartments, useFloorPlanDrafts, useFloors, usePublishFloorPlan, usePublishedFloorPlans, useRoomList, useRoomUtilization, useSaveFloorPlanDraft, type Room, type Floor } from '../hooks/useStaffData'
import { buildingStatusLabel, designationLabel, filterRooms, fmtHours, purposeLabel, roomIsOpen, roomsCsv, roomStatusLabel, typeLabel, type RoomFilter } from '../lib/campus'
import { downloadText } from '../lib/image'
import { BuildingDialog } from '../components/BuildingDialog'
import { FloorDialog } from '../components/FloorDialog'
import { RoomDialog } from '../components/RoomDialog'
import { RoomQrDialog } from '../components/RoomQrDialog'
import { BuildingQrExportDialog } from '../components/BuildingQrExportDialog'
import { useRoomsNow } from '../hooks/useData'
import { TimetableDialog } from '../components/TimetableDialog'
import { ActionsMenu } from '../components/ActionsMenu'
import { Button, Card, EmptyState, ErrorState, Skeleton, StatusDot, cx } from '../components/ui'
import { PrintSheet } from '../components/PrintSheet'
import { floorGroups, nameWithoutCode, roomRows } from '../lib/printRows'
import { FloorPlanEditor } from '../components/FloorPlan'

const STATUS_CHIPS: [RoomFilter, string][] = [['all', 'All'], ['available', 'Available'], ['maintenance', 'Maintenance'], ['unavailable', 'Unavailable']]

/** Registrar: one building with its floors and rooms. */
export default function BuildingDetail() {
  const { id } = useParams()
  const buildings = useBuildings(), floors = useFloors(), rooms = useRoomList(), depts = useDepartments(), util = useRoomUtilization()
  const planDrafts = useFloorPlanDrafts(), publishedPlans = usePublishedFloorPlans()
  const savePlan = useSaveFloorPlanDraft(), publishPlan = usePublishFloorPlan()
  const refresh = useRefreshCampus()
  const building = buildings.data?.find((b) => b.id === id)
  const photos = useBuildingPhotoUrls([building?.photo_path ?? null])
  const [q, setQ] = useState('')
  const [dept, setDept] = useState('')
  const [status, setStatus] = useState<RoomFilter>('all')
  const [showArchived, setShowArchived] = useState(false)
  const [closed, setClosed] = useState<Set<string>>(new Set())
  const [editBuilding, setEditBuilding] = useState(false)
  const [floorDialog, setFloorDialog] = useState<{ floor?: Floor } | null>(null)
  const [editingPlanFloor, setEditingPlanFloor] = useState<string | null>(null)
  const [roomDialog, setRoomDialog] = useState<{ room?: Room; floorId?: string } | null>(null)
  const [timetable, setTimetable] = useState<Room | null>(null)
  const [qrRoom, setQrRoom] = useState<Room | null>(null)
  const [bulkQr, setBulkQr] = useState(false)
  const live = useRoomsNow()
  const [err, setErr] = useState<string | null>(null)

  const fl = useMemo(() => (floors.data ?? []).filter((f) => f.building_id === id).sort((a, b) => a.level - b.level), [floors.data, id])
  const mine = useMemo(() => (rooms.data ?? []).filter((r) => r.building_id === id), [rooms.data, id])
  const shown = useMemo(() => filterRooms(mine, { q, dept, status, showArchived }, depts.data ?? []), [mine, q, dept, status, showArchived, depts.data])
  const filtering = !!(q || dept || status !== 'all')

  if (buildings.isLoading || floors.isLoading || rooms.isLoading) return <div className="workspace-page workspace-page--wide space-y-4"><Skeleton className="h-40" /><Skeleton className="h-64" /></div>
  const error = buildings.error ?? floors.error ?? rooms.error
  if (error) return <div className="p-4"><ErrorState message={(error as Error).message} onRetry={() => { void buildings.refetch(); void floors.refetch(); void rooms.refetch() }} /></div>
  if (!building) return <div className="workspace-page workspace-page--wide "><Card><EmptyState icon={<BuildingsIcon size={26} />} title="Building not found" hint="It may have been removed." action={<Link to="/buildings" className="font-semibold text-primary">Back to Campus Facilities</Link>} /></Card></div>

  const toggle = (fid: string) => setClosed((s) => { const n = new Set(s); n.has(fid) ? n.delete(fid) : n.add(fid); return n })
  const setActive = async (r: Room, active: boolean) => {
    if (!active && !window.confirm(`Archive ${r.code}? It will no longer be bookable. Past bookings are kept. You can restore it later.`)) return
    setErr(null)
    const { error: e } = await supabase.from('rooms').update({ active }).eq('id', r.id)
    if (e) setErr(campusError(e)); else refresh()
  }
  const deleteFloor = async (f: Floor) => {
    const floorRooms = mine.filter((r) => r.floor_id === f.id)
    if (floorRooms.length) {
      const archivedCount = floorRooms.filter((r) => !r.active).length
      return setErr(`${f.name} still has ${floorRooms.length} room${floorRooms.length === 1 ? '' : 's'}${archivedCount ? `, including ${archivedCount} archived` : ''}. Turn on Show archived and move them to another floor before deleting this floor.`)
    }
    if (!window.confirm(`Delete ${f.name}?`)) return
    setErr(null)
    const { error: e } = await supabase.from('floors').delete().eq('id', f.id)
    if (e) setErr(campusError(e)); else refresh()
  }
  const url = building.photo_path ? photos.data?.get(building.photo_path) : undefined

  // Print and PDF: every floor in full, with the same filters as the screen, whatever is collapsed.
  const printStatus = (r: Room) => !r.active ? 'Archived' : r.status !== 'available' ? roomStatusLabel(r.status) : !roomIsOpen(r) ? 'Closed to booking' : 'Available'
  const printRows = roomRows(floorGroups(fl, shown.map((r) => ({ floorId: r.floor_id, code: r.code, detail: `${nameWithoutCode(r.code, r.name)} · ${typeLabel(r.room_type)}`, assignment: designationLabel(r, depts.data ?? []), seats: r.capacity, status: printStatus(r), active: r.active }))))
  const printMeta = [building.location, filtering ? 'Filtered list' : '', showArchived ? 'Includes archived rooms' : ''].filter(Boolean)

  const activeRooms = mine.filter((r) => r.active)
  const seats = activeRooms.reduce((n, r) => n + r.capacity, 0)

  return (
    <div className="bd">
      <PrintSheet title={`${building.name} rooms`} meta={printMeta}
        columns={[{ label: 'Room' }, { label: 'Name and type' }, { label: 'Assignment' }, { label: 'Seats', right: true }, { label: 'Status' }]}
        rows={printRows} empty="No rooms to print." />
      <Link to="/buildings" className="bd-back print:hidden"><CaretLeft size={14} />All buildings</Link>

      {/* ---------- Building header ---------- */}
      <header className="bd-header">
        {url ? <img src={url} alt={building.name} className="bd-photo" /> : <span className="bd-photo is-empty" aria-hidden="true"><BuildingsIcon size={26} /></span>}
        <div className="bd-header-main">
          <div className="bd-title-row">
            <div className="min-w-0">
              <p className="bd-eyebrow">Building {building.code}</p>
              <h1>{building.name}</h1>
              <p className={cx('bd-location', !building.location && 'is-missing')}><MapPin size={14} aria-hidden="true" />{building.location || 'No location set'}</p>
            </div>
            <Button variant="outline" className="bd-btn print:hidden" onClick={() => setEditBuilding(true)}><PencilSimple size={15} />Edit building</Button>
          </div>
          <dl className="bd-facts">
            <div><dt>Status</dt><dd><span className={cx('bd-dot', `is-${building.status}`)} aria-hidden="true" />{buildingStatusLabel(building.status)}</dd></div>
            <div><dt>Purpose</dt><dd>{purposeLabel(building.purpose)}</dd></div>
            <div><dt>Rooms</dt><dd>{activeRooms.length}</dd></div>
            <div><dt>Floors</dt><dd>{fl.length}</dd></div>
            <div><dt>Seats</dt><dd>{seats.toLocaleString()}</dd></div>
            <div><dt>Opening hours</dt><dd>{fmtHours(building.opens_at, building.closes_at)}</dd></div>
          </dl>
        </div>
      </header>

      {/* ---------- Toolbar ---------- */}
      <div className="bd-toolbar print:hidden">
        <div className="bd-search"><MagnifyingGlass size={16} aria-hidden="true" /><input type="search" aria-label="Search rooms" placeholder="Search rooms by code or name" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select aria-label="Filter by department" value={dept} onChange={(e) => setDept(e.target.value)} className="bd-select">
          <option value="">All assignments</option><option value="shared">General / Shared</option><option value="unassigned">Unassigned</option>
          {depts.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <div role="group" aria-label="Filter by status" className="bd-seg">
          {STATUS_CHIPS.map(([v, l]) => <button key={v} aria-pressed={status === v} onClick={() => setStatus(v)}>{l}</button>)}
        </div>
        <label className="bd-check"><input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />Show archived</label>
        <div className="bd-toolbar-end">
          <ActionsMenu label={<><Export size={15} aria-hidden="true" />Export</>} accessibleLabel="Export rooms">
            <button onClick={() => setBulkQr(true)}><QrCode size={18} />Room QR codes</button>
            <button onClick={() => window.print()}><Printer size={18} />Print or save as PDF</button>
            <button onClick={() => downloadText(`${building.code}-rooms.csv`, roomsCsv(building, fl, mine, depts.data ?? []))}><TableIcon size={18} />Spreadsheet (CSV)</button>
          </ActionsMenu>
          <Button className="bd-btn" onClick={() => setFloorDialog({})}><Plus size={15} weight="bold" />Add floor</Button>
        </div>
      </div>
      {err && <p role="alert" className="bd-error">{err}</p>}

      {/* ---------- Floors ---------- */}
      {!fl.length ? <div className="bd-panel bd-empty"><Stack size={20} aria-hidden="true" /><div><p className="font-semibold">No floors yet</p><p>Add a floor, then add rooms to it.</p></div><Button className="bd-btn ml-auto" onClick={() => setFloorDialog({})}><Plus size={15} weight="bold" />Add floor</Button></div> : fl.map((f) => {
        const list = shown.filter((r) => r.floor_id === f.id).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }))
        const hiddenArchived = showArchived ? 0 : mine.filter((r) => r.floor_id === f.id && !r.active).length
        if (filtering && !list.length) return null
        const open = !closed.has(f.id)
        const floorSeats = list.filter(r => r.active).reduce((n, r) => n + r.capacity, 0)
        return (
          <section key={f.id} className="bd-panel print-keep" aria-labelledby={`floor-${f.id}`}>
            <div className="bd-floor-head">
              <button aria-expanded={open} aria-controls={`floor-body-${f.id}`} onClick={() => toggle(f.id)} className="bd-floor-toggle">
                <CaretDown size={14} className={cx('transition-transform', !open && '-rotate-90')} aria-hidden="true" />
                <span id={`floor-${f.id}`} className="bd-floor-name">{f.name}</span>
                <span className="bd-floor-meta">{list.length} room{list.length === 1 ? '' : 's'} · {floorSeats.toLocaleString()} seats{hiddenArchived > 0 ? ` · ${hiddenArchived} archived hidden` : ''}</span>
              </button>
            <div className="bd-floor-actions print:hidden">
                <Button variant="outline" className="bd-btn is-sm" aria-expanded={editingPlanFloor === f.id}
                  onClick={() => { if (closed.has(f.id)) toggle(f.id); setEditingPlanFloor(editingPlanFloor === f.id ? null : f.id) }}>
                  <MapTrifold size={14} />{publishedPlans.data?.some(plan => plan.floor_id === f.id) ? 'Edit floor plan' : 'Create floor plan'}
                </Button>
                <Button variant="outline" className="bd-btn is-sm" onClick={() => setRoomDialog({ floorId: f.id })}><Plus size={13} weight="bold" />Add room</Button>
                <ActionsMenu compact accessibleLabel={`Actions for ${f.name}`}>
                  <button onClick={() => setFloorDialog({ floor: f })}><PencilSimple size={18} />Rename floor</button>
                  <button className="text-danger" onClick={() => void deleteFloor(f)}><Trash size={18} />Delete floor</button>
                </ActionsMenu>
              </div>
            </div>
            {open && <div id={`floor-body-${f.id}`}>{list.length ? (
              <div className="bd-table-wrap"><table className="bd-table">
                <caption className="sr-only">Rooms on {f.name}</caption>
                <thead><tr><th scope="col">Room</th><th scope="col">Assignment</th><th scope="col" className="text-right">Seats</th><th scope="col">Live status</th><th scope="col">Utilization · 30 days</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>{list.map((r) => {
                  const pct = util.data?.get(r.id)
                  const liveRoom = live.data?.find(x => x.room_id === r.id)
                  return <tr key={r.id} className={cx(!r.active && 'is-archived')}>
                    <th scope="row"><span className="bd-code">{r.code}</span><span className="bd-sub">{r.name} · {typeLabel(r.room_type)}</span></th>
                    <td data-label="Assignment"><span className={cx('bd-tag', r.designation === 'unassigned' ? 'is-warn' : r.designation === 'shared' ? 'is-shared' : 'is-dept')}>{designationLabel(r, depts.data ?? [])}</span></td>
                    <td data-label="Seats" className="text-right tabular-nums">{r.capacity}</td>
                    <td data-label="Live status">
                      {!r.active ? <span className="bd-tag is-muted">Archived</span>
                        : r.status !== 'available' ? <span className="bd-tag is-danger">{roomStatusLabel(r.status)}</span>
                        : !roomIsOpen(r) ? <span className="bd-tag is-muted">Closed to booking</span>
                        : live.isError ? <span className="bd-na">Unavailable</span>
                        : live.isLoading ? <span className="bd-na">Checking…</span>
                        : liveRoom ? <StatusDot status={liveRoom.status} /> : <span className="bd-na">Unavailable</span>}
                    </td>
                    <td data-label="Utilization">{pct == null ? <span className="bd-na">—</span> : pct === 0 ? <span className="bd-na">No bookings yet</span>
                      : <span className="bd-util"><span className="bd-meter" role="img" aria-label={`Utilization ${Math.round(pct)} percent`}><span style={{ width: `${Math.min(100, Math.max(2, pct))}%` }} /></span><span className="tabular-nums">{Math.round(pct)}%</span></span>}</td>
                    <td className="bd-row-actions print:hidden">
                      <button type="button" className="bd-icon" onClick={() => setQrRoom(r)} aria-label={`QR code for ${r.code}`} title="View / print QR code"><QrCode size={16} /></button>
                      <button type="button" className="bd-icon" onClick={() => setRoomDialog({ room: r })} aria-label={`Edit ${r.code}`} title="Edit room"><PencilSimple size={16} /></button>
                      <ActionsMenu compact accessibleLabel={`More actions for ${r.code}`}>
                        <button onClick={() => setTimetable(r)}><CalendarDots size={18} />Weekly timetable</button>
                        {r.active ? <button onClick={() => void setActive(r, false)}><Archive size={18} />Archive room</button>
                          : <button onClick={() => void setActive(r, true)}><ArrowCounterClockwise size={18} />Restore room</button>}
                      </ActionsMenu>
                    </td>
                  </tr>
                })}</tbody>
              </table></div>
            ) : <div className="bd-floor-empty"><DoorOpen size={16} aria-hidden="true" />No rooms on this floor yet.<button type="button" className="bd-link" onClick={() => setRoomDialog({ floorId: f.id })}>Add the first room</button></div>}
              {editingPlanFloor === f.id && <FloorPlanEditor building={building} floor={f} rooms={mine.filter(room => room.floor_id === f.id && room.active)}
                draft={planDrafts.data?.find(plan => plan.floor_id === f.id)?.layout} published={publishedPlans.data?.find(plan => plan.floor_id === f.id)?.layout}
                sourceImagePath={planDrafts.data?.find(plan => plan.floor_id === f.id)?.source_image_path ?? publishedPlans.data?.find(plan => plan.floor_id === f.id)?.source_image_path}
                scaleX={planDrafts.data?.find(plan => plan.floor_id === f.id)?.scale_x_m_per_unit ?? publishedPlans.data?.find(plan => plan.floor_id === f.id)?.scale_x_m_per_unit}
                scaleY={planDrafts.data?.find(plan => plan.floor_id === f.id)?.scale_y_m_per_unit ?? publishedPlans.data?.find(plan => plan.floor_id === f.id)?.scale_y_m_per_unit}
                onSave={(layout, sourceImagePath, scaleX, scaleY) => savePlan.mutateAsync({ floorId: f.id, layout, sourceImagePath, scaleX, scaleY })}
                onPublish={async () => { await publishPlan.mutateAsync(f.id); await publishedPlans.refetch() }}
                busy={savePlan.isPending || publishPlan.isPending} error={(savePlan.error ?? publishPlan.error)?.message} />}</div>}
          </section>
        )
      })}
      {filtering && fl.length > 0 && !shown.length && <div className="bd-panel bd-empty"><MagnifyingGlass size={20} aria-hidden="true" /><div><p className="font-semibold">No rooms match</p><p>Clear the search or filters.</p></div><button type="button" className="bd-link ml-auto" onClick={() => { setQ(''); setDept(''); setStatus('all') }}>Clear filters</button></div>}

      {editBuilding && <BuildingDialog building={building} onClose={() => setEditBuilding(false)} />}
      {floorDialog && <FloorDialog buildingId={building.id} floors={fl} floor={floorDialog.floor} onClose={() => setFloorDialog(null)} />}
      {roomDialog && <RoomDialog room={roomDialog.room} defaultFloorId={roomDialog.floorId} onClose={() => setRoomDialog(null)} />}
      {timetable && <TimetableDialog room={timetable} building={building} onClose={() => setTimetable(null)} />}
      {qrRoom && <RoomQrDialog room={qrRoom} onClose={() => setQrRoom(null)} />}
      {bulkQr && <BuildingQrExportDialog building={building} onClose={() => setBulkQr(false)} />}
    </div>
  )
}
