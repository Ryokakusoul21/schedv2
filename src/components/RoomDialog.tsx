import { useMemo, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { campusError, useRefreshCampus } from '../hooks/useCampus'
import { useBuildings, useDepartments, useFloors, type Designation, type Room } from '../hooks/useStaffData'
import { ROOM_STATUSES, ROOM_TYPES } from '../lib/campus'
import { Button } from './ui'
import { Dialog } from './Dialog'
import { Field, inputCls } from './form'
import { QrPanel, ReferencePhoto } from './RoomExtras'

/** Add or edit a room (the form from the registrar's reference design). New rooms start UNASSIGNED and cannot be booked until designated. */
export function RoomDialog({ room, defaultFloorId, onClose }: { room?: Room; defaultFloorId?: string; onClose: () => void }) {
  const refresh = useRefreshCampus()
  const buildings = useBuildings()
  const floors = useFloors()
  const depts = useDepartments()

  const [code, setCode] = useState(room?.code ?? '')
  const [name, setName] = useState(room?.name ?? '')
  const [floorId, setFloorId] = useState(room?.floor_id ?? defaultFloorId ?? '')
  const [capacity, setCapacity] = useState(String(room?.capacity ?? 30))
  const [type, setType] = useState(room?.room_type ?? 'classroom')
  const [status, setStatus] = useState<string>(room?.status ?? 'available')
  const [equipment, setEquipment] = useState((room?.equipment ?? []).join(', '))
  // "" = Unassigned, "shared" = General / Shared, otherwise a department id
  const [desig, setDesig] = useState(room ? (room.designation === 'department' ? room.owner_department_id ?? '' : room.designation === 'shared' ? 'shared' : '') : '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const groups = useMemo(() => (buildings.data ?? []).filter((b) => b.active || b.id === room?.building_id)
    .map((b) => ({ b, list: (floors.data ?? []).filter((f) => f.building_id === b.id).sort((x, y) => x.level - y.level) })).filter((g) => g.list.length), [buildings.data, floors.data, room?.building_id])
  const chosen = floors.data?.find((f) => f.id === floorId)
  const codeChanged = !!room && code.trim().toUpperCase() !== room.code

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!chosen) return setErr('Choose a building and floor.')
    setBusy(true); setErr(null)
    const designation: Designation = desig === '' ? 'unassigned' : desig === 'shared' ? 'shared' : 'department'
    const row = {
      code: code.trim().toUpperCase(), name: name.trim(), building_id: chosen.building_id, floor_id: chosen.id, capacity: Number(capacity), room_type: type, status,
      equipment: equipment.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean), designation, owner_department_id: designation === 'department' ? desig : null,
    }
    try {
      const { error } = room ? await supabase.from('rooms').update(row).eq('id', room.id) : await supabase.from('rooms').insert(row)
      if (error) throw error
      refresh(); onClose()
    } catch (e2) { setErr(campusError(e2)) } finally { setBusy(false) }
  }

  return (
    <Dialog className="facility-editor" title={room ? `Edit ${room.code} · ${room.name}` : 'Add room'} onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        <div className="facility-editor-pair">
          <Field label="Room number *" hint="Capital letters, numbers and dashes. It appears in the room's QR link."><input required maxLength={40} value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))} className={`${inputCls} uppercase`} /></Field>
          <Field label="Room name *"><input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} /></Field>
        </div>
        {codeChanged && <p className="rounded-xl bg-accent-light p-3 text-sm text-warning">Changing the number breaks printed QR codes. Reprint after saving.</p>}
        <Field label="Building & floor *">
          <select required value={floorId} onChange={(e) => setFloorId(e.target.value)} className={inputCls}>
            <option value="">Choose…</option>
            {groups.map((g) => <optgroup key={g.b.id} label={g.b.name}>{g.list.map((f) => <option key={f.id} value={f.id}>{g.b.name} — {f.name}</option>)}</optgroup>)}
          </select>
        </Field>
        {!groups.length && <p className="text-sm text-warning">Add a building and at least one floor first.</p>}
        <div className="facility-editor-pair">
          <Field label="Seating capacity *"><input required type="number" min={1} max={2000} value={capacity} onChange={(e) => setCapacity(e.target.value)} className={inputCls} /></Field>
          <Field label="Room type *"><select value={type} onChange={(e) => setType(e.target.value)} className={inputCls}>{ROOM_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Status *"><select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>{ROOM_STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        </div>
        <Field label="Equipment (comma-separated)"><input value={equipment} onChange={(e) => setEquipment(e.target.value)} placeholder="Projector, Air conditioning, 40 computers" className={inputCls} /></Field>
        <Field label="Department designation" hint="Shared: every department. Unassigned: closed to booking.">
          <select value={desig} onChange={(e) => setDesig(e.target.value)} className={inputCls}>
            <option value="">Unassigned</option>
            <option value="shared">General / Shared</option>
            {depts.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </Field>
        {err && <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-danger">{err}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={busy || !groups.length}>{busy ? 'Saving…' : 'Save'}</Button>
        </div>
      </form>
      {room && (
        <div className="mt-5 space-y-5 border-t border-line pt-5">
          <ReferencePhoto room={room} onSaved={refresh} />
          <QrPanel room={room} onChanged={refresh} />
        </div>
      )}
    </Dialog>
  )
}
