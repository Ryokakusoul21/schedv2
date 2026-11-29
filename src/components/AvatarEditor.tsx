import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Camera, ImageSquare, Trash, ArrowCounterClockwise } from '@phosphor-icons/react'
import { useAuth } from '../lib/auth'
import { useAvatarActions, useAvatarUrl } from '../lib/avatar'
import { Dialog } from './Dialog'
import { Button } from './ui'
import { FormError } from './form'
import { ActionsMenu } from './ActionsMenu'

const initials = (n?: string | null) => (n ?? '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?'

/** Round avatar: photo when set, otherwise initials. */
export function Avatar({ className = '' }: { className?: string }) {
  const { profile } = useAuth()
  const url = useAvatarUrl()
  return url ? <img src={url} alt="" className={`avatar-img ${className}`} /> : <span className={className} aria-hidden="true">{initials(profile?.full_name)}</span>
}

/** Front-camera capture in a dialog; returns a JPEG blob. */
function CameraDialog({ onClose, onShot }: { onClose: () => void; onShot: (b: Blob) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [shot, setShot] = useState<string | null>(null)
  const stop = useCallback(() => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null }, [])
  const start = useCallback(async () => {
    setError(null); setShot(null)
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 720 } }, audio: false })
      if (video.current) { video.current.srcObject = stream.current; await video.current.play() }
    } catch { setError('Camera unavailable. Allow camera access, then retry.') }
  }, [])
  useEffect(() => { void start(); return stop }, [start, stop])

  const capture = () => {
    const v = video.current, c = canvas.current
    if (!v || !c || !v.videoWidth) return
    const s = Math.min(v.videoWidth, v.videoHeight)
    c.width = s; c.height = s
    c.getContext('2d')!.drawImage(v, (v.videoWidth - s) / 2, (v.videoHeight - s) / 2, s, s, 0, 0, s, s)
    setShot(c.toDataURL('image/jpeg', 0.85)); stop()
  }
  const use = () => canvas.current?.toBlob((b) => { if (b) { onShot(b); onClose() } }, 'image/jpeg', 0.85)

  return (
    <Dialog title="Take a photo" onClose={() => { stop(); onClose() }}>
      <div className="space-y-3">
        <div className="avatar-cam">
          {shot ? <img src={shot} alt="Captured photo" /> : <video ref={video} playsInline muted />}
          <canvas ref={canvas} hidden />
        </div>
        {error && <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-danger">{error}</p>}
        <div className="flex gap-2">
          {shot ? <>
            <Button variant="outline" className="flex-1" onClick={() => void start()}><ArrowCounterClockwise size={18} /> Retake</Button>
            <Button className="flex-1" onClick={use}>Use photo</Button>
          </> : <Button className="flex-1" onClick={capture} disabled={!!error}><Camera size={18} /> Capture</Button>}
        </div>
      </div>
    </Dialog>
  )
}

/** "Change photo" menu: upload, take a photo, or remove (with a confirm dialog). */
export function PhotoMenu() {
  const { profile } = useAuth()
  const { upload, remove } = useAvatarActions()
  const file = useRef<HTMLInputElement>(null)
  const [cam, setCam] = useState(false)
  const [ask, setAsk] = useState(false)
  const busy = upload.isPending || remove.isPending
  const pick = (e: ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) upload.mutate(f) }
  return (
    <div className="photo-menu">
      <ActionsMenu accessibleLabel="Change photo" label={<><Camera size={18} />{upload.isPending ? 'Uploading…' : remove.isPending ? 'Removing…' : 'Change photo'}</>}>
        <button type="button" disabled={busy} onClick={() => file.current?.click()}><ImageSquare size={18} />Upload a photo</button>
        {'mediaDevices' in navigator && <button type="button" disabled={busy} onClick={() => setCam(true)}><Camera size={18} />Take a photo</button>}
        {profile?.avatar_path && <button type="button" className="photo-remove" disabled={busy} onClick={() => setAsk(true)}><Trash size={18} />Remove photo</button>}
      </ActionsMenu>
      <FormError error={upload.error ?? remove.error} />
      <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={pick} />
      {cam && <CameraDialog onClose={() => setCam(false)} onShot={(b) => upload.mutate(b)} />}
      {ask && (
        <Dialog title="Remove your photo?" onClose={() => setAsk(false)}>
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setAsk(false)}>Cancel</Button>
            <Button variant="danger" className="flex-1" onClick={() => { setAsk(false); remove.mutate() }}>Remove</Button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
