import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { campusError, useRefreshCampus } from '../hooks/useCampus'
import type { Floor } from '../hooks/useStaffData'
import { floorName, nextLevel } from '../lib/campus'
import { Button } from './ui'
import { Dialog } from './Dialog'
import { Field, inputCls } from './form'

/** Add a floor to a building, or rename one. A floor's level (its order) is set when it is added. */
export function FloorDialog({ buildingId, floors, floor, onClose }: { buildingId: string; floors: Floor[]; floor?: Floor; onClose: () => void }) {
  const refresh = useRefreshCampus()
  const startLevel = floor?.level ?? nextLevel(floors)
  const [level, setLevel] = useState(String(startLevel))
  const [name, setName] = useState(floor?.name ?? floorName(startLevel))
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null)
    try {
      if (floor) { const { error } = await supabase.from('floors').update({ name: name.trim() }).eq('id', floor.id); if (error) throw error }
      else { const { error } = await supabase.from('floors').insert({ building_id: buildingId, level: Number(level), name: name.trim() }); if (error) throw error }
      refresh(); onClose()
    } catch (e2) { setErr(campusError(e2)) } finally { setBusy(false) }
  }

  return (
    <Dialog title={floor ? `Rename ${floor.name}` : 'Add floor'} onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        {!floor && (
          <Field label="Level" hint="1 = ground floor. 0 or below = basement.">
            <input required type="number" min={-3} max={50} value={level} onChange={(e) => { setLevel(e.target.value); if (!touched) setName(floorName(Number(e.target.value))) }} className={inputCls} />
          </Field>
        )}
        <Field label="Floor name *"><input required maxLength={60} value={name} onChange={(e) => { setName(e.target.value); setTouched(true) }} className={inputCls} /></Field>
        {err && <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-danger">{err}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={busy || !name.trim()}>{busy ? 'Saving…' : floor ? 'Rename' : 'Add floor'}</Button>
        </div>
      </form>
    </Dialog>
  )
}
