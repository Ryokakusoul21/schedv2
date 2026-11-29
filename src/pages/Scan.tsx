import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Keyboard } from '@phosphor-icons/react'
import type QrScannerType from 'qr-scanner'
import { Button, Card, SectionTitle } from '../components/ui'
import { routeFromQr, venueTypedCode } from '../lib/qr'

const CAMERA_MSG = 'Camera unavailable. Type the code from the sign instead.'

export default function Scan() {
  const nav = useNavigate()
  const video = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [typed, setTyped] = useState('')

  useEffect(() => {
    const el = video.current
    if (!el) return
    let scanner: QrScannerType | undefined
    let cancelled = false
    ;(async () => {
      // Loaded on demand so the scanner (and its worker) only cost anything on this screen. Works on iPhone Safari too.
      const QrScanner = (await import('qr-scanner')).default
      if (cancelled) return
      if (!(await QrScanner.hasCamera())) { setError(CAMERA_MSG); return }
      scanner = new QrScanner(
        el,
        (result) => {
          const route = routeFromQr(result.data, window.location.origin)
          if (route) { scanner?.stop(); nav(route) }
          else setError('Scan a room or campus venue QR code.')
        },
        { returnDetailedScanResult: true, preferredCamera: 'environment', maxScansPerSecond: 10, highlightScanRegion: false },
      )
      await scanner.start()
    })().catch(() => { if (!cancelled) setError(CAMERA_MSG) })
    return () => { cancelled = true; scanner?.destroy() }
  }, [nav])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const c = typed.trim().toUpperCase()
    if (venueTypedCode.test(c)) nav('/v/' + encodeURIComponent(c))
    else if (/^[A-Z0-9_-]{2,40}$/.test(c)) nav(`/r/${c}`)
    else setError('Enter the short code printed under the QR.')
  }

  return (
    <div className="workspace-page workspace-page--focused space-y-4">
      <SectionTitle>Scan QR</SectionTitle>
      <Card className="overflow-hidden">
        <video ref={video} muted playsInline className="aspect-square w-full bg-ink object-cover" aria-label="Camera viewfinder" />
      </Card>
      <form onSubmit={submit} className="space-y-2">
        <label className="block text-sm font-medium" htmlFor="code">Or type the room or venue code</label>
        <div className="flex gap-2">
          <input id="code" value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="characters" autoComplete="off" maxLength={40}
            className="min-h-12 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 text-base uppercase" placeholder="M204 or V:GMS1" />
          <Button type="submit"><Keyboard size={20} /> Go</Button>
        </div>
      </form>
      {error && <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-danger">{error}</p>}
    </div>
  )
}
