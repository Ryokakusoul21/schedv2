import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import { supabase } from '../lib/supabase'
import { toJpeg } from '../lib/image'
import { useSignedUrl } from '../hooks/usePhotos'
import { revokeRoomQr, roomQrLink, type Room } from '../hooks/useStaffData'
import { Skeleton } from './ui'
import { ConfirmButton } from './form'
import { Button } from './ui'
import { Printer } from '@phosphor-icons/react'
import { printRoomQr } from '../lib/print'

/** The picture the AI compares each post-use photo against. Registrar only (enforced by the storage policy). */
export function ReferencePhoto({ room, onSaved }: { room: Room; onSaved: () => void }) {
  const [path, setPath] = useState(room.reference_photo_path)
  const url = useSignedUrl('room-reference', path)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const upload = async (file: File) => {
    setBusy(true); setErr(null)
    try {
      const p = room.id + '.jpg'
      const up = await supabase.storage.from('room-reference').upload(p, await toJpeg(file, 1280), { upsert: true, contentType: 'image/jpeg' })
      if (up.error) throw up.error
      const { error } = await supabase.from('rooms').update({ reference_photo_path: p }).eq('id', room.id)
      if (error) throw error
      setPath(p); onSaved()
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <div className="space-y-2">
      <div className="text-sm font-medium">Reference photo <span className="font-normal text-ink-soft">(the room when tidy)</span></div>
      {url.data && <img src={url.data} alt={`Reference of ${room.name} when tidy`} className="max-h-44 w-full rounded-xl object-cover" />}
      <input type="file" accept="image/*" aria-label="Upload reference photo" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void upload(f) }} className="block w-full text-sm" />
      {busy && <p className="text-xs text-ink-soft">Uploading…</p>}
      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
    </div>
  )
}

/** Printable QR for the room, with revoke-and-regenerate. The typed code is shown under it. */
export function QrPanel({ room, onChanged }: { room: Room; onChanged: () => void }) {
  const [img, setImg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [short, setShort] = useState(room.short_code)
  const requestVersion = useRef(0)
  const load = async () => {
    const version = ++requestVersion.current
    setErr(null); setImg(null)
    try {
      const path = await roomQrLink(room.id)
      const nextImg = await QRCode.toDataURL(window.location.origin + path, { width: 640, margin: 4, color: { dark: '#152238', light: '#FFFFFF' } })
      const { data, error } = await supabase.from('rooms').select('short_code').eq('id', room.id).single()
      if (error) throw error
      if (!data) throw new Error('The room code could not be loaded. Please try again.')
      if (version !== requestVersion.current) return
      setShort(data.short_code)
      setImg(nextImg)
    } catch (e) { if (version === requestVersion.current) setErr((e as Error).message) }
  }
  useEffect(() => { void load(); return () => { requestVersion.current++ } }, [room.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const revoke = async () => {
    requestVersion.current++; setImg(null); setBusy(true); setErr(null)
    try { await revokeRoomQr(room.id); await load(); onChanged() } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <div className="space-y-2 text-center">
      <div className="text-left text-sm font-medium">QR code</div>
      {img ? <img src={img} alt={`QR code for ${room.name}`} className="mx-auto aspect-square w-full max-w-[240px]" /> : !err && <Skeleton className="mx-auto aspect-square w-full max-w-[240px]" />}
      <div className="text-sm text-ink-soft">Typed code: <span className="font-bold tracking-widest text-ink">{short}</span></div>
      {err && <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-danger">{err}</p>}
      {err && <Button type="button" variant="ghost" onClick={() => void load()}>Retry QR code</Button>}
      <Button type="button" variant="outline" disabled={!img || busy || !!err} onClick={() => { if (img) void printRoomQr({ image: img, code: room.code, name: room.name, shortCode: short }).catch(e => setErr((e as Error).message)) }}><Printer size={18} />Print room QR</Button>
      <p className="text-xs text-ink-soft">Printed copies stop working; a new code is created.</p>
      <ConfirmButton label="Revoke and regenerate" onConfirm={revoke} disabled={busy} />
    </div>
  )
}
