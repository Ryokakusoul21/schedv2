import { useEffect, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { detailKeys, detailLabels, statuses, type Venue } from '../hooks/useVenues'
import { supabase } from '../lib/supabase'
import { toJpeg } from '../lib/image'
import { VenueQr } from './VenueQr'
import { Dialog } from './Dialog'
import { Field, FormError, inputCls } from './form'
import { Button } from './ui'

async function photoData(file: File) {
  const blob = await toJpeg(file, 960, 0.78)
  if (blob.size > 599000) throw new Error('Choose a smaller photo.')
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Could not read this photo.'))
    reader.readAsDataURL(blob)
  })
}

export function VenueEditor({ venue, close }: { venue: Venue; close: () => void }) {
  const court = venue.kind === 'Court'
  const hints = {
    location: court ? 'Nearest building, entrance and accessible route' : 'Audience entrance, backstage entrance and accessible route',
    capacity: court ? 'Player capacity and spectator seating' : 'Performer capacity and audience seating',
    dimensions: court ? 'Playing area and roof coverage' : 'Usable width, depth and height',
    equipment: court ? 'Hoops, nets, scoreboard and seating' : 'Sound, lighting, power and projection',
    setup: 'Supported events, setup time and usage rules',
    combined_note: 'Describe when this event also needs the adjacent ' + (court ? 'stage.' : 'court.'),
  }
  const cache = useQueryClient()
  const [draft, setDraft] = useState(venue)
  const [file, setFile] = useState<File>()
  const [preview, setPreview] = useState('')
  useEffect(() => {
    if (!file) { setPreview(''); return }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>()
  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError(null)
    try {
      const patch: Record<string, string | null> = {}
      for (const key of [...detailKeys, 'status'] as const) {
        if (draft[key] !== venue[key]) patch[key] = draft[key].trim()
      }
      if (file) patch.photo = await photoData(file)
      if (Object.keys(patch).length) {
        const { error } = await supabase.from('venues').update(patch).eq('id', venue.id).select('id').single()
        if (error) throw new Error(error.message)
        await cache.invalidateQueries({ queryKey: ['venues'] })
      }
      close()
    } catch (e) { setError(e) } finally { setBusy(false) }
  }
  return <Dialog className="facility-editor venue-editor" title={`Edit ${venue.campus} ${venue.kind}`} closeDisabled={busy} onClose={busy ? () => {} : close}>
    <form onSubmit={save}>
      <fieldset disabled={busy} className="venue-editor-body">
        <dl className="facility-editor-pair venue-identity-fields">
          <div><dt>{venue.kind} name</dt><dd>{venue.campus} {venue.kind}</dd></div>
          <div><dt>Campus</dt><dd>{venue.campus}</dd></div>
        </dl>
        <div className="facility-editor-pair">
          <Field label="Capacity"><input className={inputCls} placeholder={hints.capacity} maxLength={2000} value={draft.capacity} onChange={e => setDraft({ ...draft, capacity: e.target.value })} /></Field>
          <Field label="Status"><select className={inputCls} value={draft.status} onChange={e => setDraft({ ...draft, status: e.target.value as Venue['status'] })}>{statuses.map(s => <option key={s}>{s}</option>)}</select></Field>
        </div>
        {detailKeys.filter(k => k !== 'capacity').map(k => <Field key={k} label={detailLabels[k]}>
          <textarea className={inputCls} rows={2} placeholder={hints[k]} maxLength={2000} value={draft[k]} onChange={e => setDraft({ ...draft, [k]: e.target.value })} />
        </Field>)}
        <section className="venue-editor-section">
          <Field label="Reference photo"><input type="file" accept="image/*" onChange={e => setFile(e.target.files?.[0])} /></Field>
          {(preview || venue.photo) && <img src={preview || venue.photo!} className="venue-photo-preview" alt={preview ? 'Replacement venue photo preview' : 'Current venue photo'} />}
        </section>
        <section className="venue-editor-section">
          <VenueQr venue={venue} />
        </section>
      </fieldset>
      <footer className="venue-editor-footer"><FormError error={error} /><div>
        <a className="timetable-link mr-auto self-center" href={'/venues/' + venue.id + '#timetable'} target="_blank" rel="noreferrer">View timetable <span className="sr-only">(opens in a new tab)</span></a>
        <Button type="button" variant="ghost" disabled={busy} onClick={close}>Cancel</Button>
        <Button type="submit" disabled={busy}>{busy ? 'Saving...' : 'Save'}</Button>
      </div></footer>
    </form>
  </Dialog>
}
