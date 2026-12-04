import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Buildings as BuildingsIcon, ImageSquare, Trash, UploadSimple } from '@phosphor-icons/react'
import { supabase } from '../lib/supabase'
import { toJpeg } from '../lib/image'
import { campusError, useBuildingPhotoUrls, useRefreshCampus } from '../hooks/useCampus'
import type { Building } from '../hooks/useStaffData'
import { buildingCampus, BUILDING_STATUSES, hhmm, PURPOSES } from '../lib/campus'
import { campuses } from '../lib/venues'
import { Button } from './ui'
import { Dialog } from './Dialog'
import { Field, inputCls } from './form'

/** Add a building, or edit its details and photo. Registrar only (the database enforces it). */
export function BuildingDialog({ building, onClose, onSaved }: { building?: Building; onClose: () => void; onSaved?: (id: string) => void }) {
  const refresh = useRefreshCampus()
  const [name, setName] = useState(building?.name ?? '')
  const [code, setCode] = useState(building?.code ?? '')
  const [campus, setCampus] = useState(building ? buildingCampus(building) : '')
  const [location, setLocation] = useState(building?.location ?? '')
  const [purpose, setPurpose] = useState<string>(building?.purpose ?? 'academic')
  const [status, setStatus] = useState<string>(building?.status ?? 'operational')
  const [opens, setOpens] = useState(hhmm(building?.opens_at ?? '07:00'))
  const [closes, setCloses] = useState(hhmm(building?.closes_at ?? '19:00'))
  const [width, setWidth] = useState(building?.width_m == null ? '' : String(building.width_m))
  const [length, setLength] = useState(building?.length_m == null ? '' : String(building.length_m))
  const [dimensionUnit, setDimensionUnit] = useState<'m' | 'ft'>('m')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const fixedCampus = buildingCampus({ code, name, campus: null })
  const badHours = closes <= opens
  const unitToMeters = dimensionUnit === 'ft' ? .3048 : 1
  const widthM = width.trim() ? Number(width) * unitToMeters : null
  const lengthM = length.trim() ? Number(length) * unitToMeters : null
  const badDimensions = (widthM === null) !== (lengthM === null) || (widthM !== null && (!Number.isFinite(widthM) || widthM < 1 || widthM > 1000)) || (lengthM !== null && (!Number.isFinite(lengthM) || lengthM < 1 || lengthM > 1000))
  const current = useBuildingPhotoUrls([building?.photo_path ?? null]).data?.get(building?.photo_path ?? '')
  const [preview, setPreview] = useState<string | null>(null)
  const pick = useRef<HTMLInputElement>(null)
  const [drag, setDrag] = useState(false)
  // Local preview of a newly chosen photo; released when replaced or closed.
  useEffect(() => { if (!file) { setPreview(null); return } const u = URL.createObjectURL(file); setPreview(u); return () => URL.revokeObjectURL(u) }, [file])
  const take = (f?: File | null) => { if (f && f.type.startsWith('image/')) setFile(f) }
  const shown = preview ?? current

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (badHours || badDimensions) return
    setBusy(true); setErr(null)
    try {
      const row: Record<string, unknown> = { campus: fixedCampus || campus || null, name: name.trim(), location: location.trim(), purpose, status, opens_at: opens, closes_at: closes, width_m: widthM, length_m: lengthM }
      if (code.trim()) row.code = code.trim().toUpperCase()   // left blank on a new building = made from the name
      let id = building?.id
      if (id) { const { error } = await supabase.from('buildings').update(row).eq('id', id); if (error) throw error }
      else { const { data, error } = await supabase.from('buildings').insert(row).select('id').single(); if (error) throw error; id = data.id as string }
      if (file && id) {
        const path = `${id}.jpg`
        const up = await supabase.storage.from('building-photos').upload(path, await toJpeg(file, 1600), { upsert: true, contentType: 'image/jpeg' })
        if (up.error) throw up.error
        const { error } = await supabase.from('buildings').update({ photo_path: path }).eq('id', id)
        if (error) throw error
      }
      refresh(); onSaved?.(id!); onClose()
    } catch (e2) { setErr(campusError(e2)) } finally { setBusy(false) }
  }

  return (
    <Dialog title={building ? `Edit ${building.name}` : 'Add building'} onClose={onClose} wide>
      <form onSubmit={save} className="bdlg">
        <div className="bdlg-photo">
          <div className={`bdlg-drop${drag ? ' is-drag' : ''}${shown ? ' has-img' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); take(e.dataTransfer.files?.[0]) }}>
            {shown ? <img src={shown} alt={`${name || 'Building'} photo`} />
              : <span className="bdlg-empty"><BuildingsIcon size={34} aria-hidden="true" /><span>Drop a photo here</span></span>}
            {code && <span className="bcard-code">{code}</span>}
          </div>
          <input ref={pick} type="file" accept="image/*" className="sr-only" aria-label="Choose building photo" onChange={(e) => take(e.target.files?.[0])} />
          <div className="bdlg-photo-actions">
            <button type="button" className="ay-btn" onClick={() => pick.current?.click()}>{shown ? <ImageSquare size={14} /> : <UploadSimple size={14} />}{shown ? 'Change photo' : 'Upload photo'}</button>
            {file && <button type="button" className="ay-btn" onClick={() => { setFile(null); if (pick.current) pick.current.value = '' }}><Trash size={14} />Discard new photo</button>}
          </div>
          <p className="bdlg-hint">{file ? `${file.name} · saved when you click Save` : 'Shown on the building card. JPEG or PNG.'}</p>
        </div>

        <div className="bdlg-fields">
          <fieldset className="bdlg-group">
            <legend>Details</legend>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_8rem]">
              <Field label="Building name"><input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} /></Field>
              <Field label="Code"><input maxLength={12} value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))} className={`${inputCls} uppercase`} placeholder={building ? undefined : 'Automatic'} /></Field>
            </div>
            <Field label="Campus"><select disabled={Boolean(fixedCampus)} value={fixedCampus || campus} onChange={e => setCampus(e.target.value)} className={inputCls}><option value="">Unassigned campus</option>{campuses.map(c => <option key={c}>{c}</option>)}</select></Field>
            <Field label="Location"><input maxLength={160} value={location} onChange={(e) => setLocation(e.target.value)} className={inputCls} placeholder="For example: Main campus, facing the quadrangle" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Purpose"><select value={purpose} onChange={(e) => setPurpose(e.target.value)} className={inputCls}>{PURPOSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
              <Field label="Status"><select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>{BUILDING_STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            </div>
          </fieldset>
          <fieldset className="bdlg-group">
            <legend>Building dimensions</legend>
            <Field label="Unit"><select value={dimensionUnit} onChange={event => { const next = event.target.value as 'm' | 'ft'; if (next !== dimensionUnit) { const factor = dimensionUnit === 'm' ? 1 / .3048 : .3048; setWidth(value => value ? String(Math.round(Number(value) * factor * 100) / 100) : ''); setLength(value => value ? String(Math.round(Number(value) * factor * 100) / 100) : ''); setDimensionUnit(next) } }} className={inputCls}><option value="m">Meters</option><option value="ft">Feet</option></select></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={`Width (${dimensionUnit})`}><input type="number" min="1" max="1000" step="0.1" value={width} onChange={e => setWidth(e.target.value)} className={inputCls} placeholder="Optional" /></Field>
              <Field label={`Length (${dimensionUnit})`}><input type="number" min="1" max="1000" step="0.1" value={length} onChange={e => setLength(e.target.value)} className={inputCls} placeholder="Optional" /></Field>
            </div>
            <p className="text-xs text-ink-soft">Used to scale published floor plans and the 3D building footprint. Enter both dimensions.</p>
            {badDimensions && <p role="alert" className="text-sm text-danger">Enter both dimensions between 1 and 1,000 meters.</p>}
          </fieldset>
          <fieldset className="bdlg-group">
            <legend>Opening hours</legend>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Opens"><input required type="time" value={opens} onChange={(e) => setOpens(e.target.value)} className={inputCls} /></Field>
              <Field label="Closes"><input required type="time" value={closes} onChange={(e) => setCloses(e.target.value)} className={inputCls} /></Field>
            </div>
            {badHours && <p role="alert" className="text-sm text-danger">The closing time must be after the opening time.</p>}
          </fieldset>
          {err && <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-danger">{err}</p>}
        </div>

        <div className="bdlg-foot">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={busy || badHours || badDimensions || !name.trim()}>{busy ? 'Saving…' : building ? 'Save changes' : 'Add building'}</Button>
        </div>
      </form>
    </Dialog>
  )
}
