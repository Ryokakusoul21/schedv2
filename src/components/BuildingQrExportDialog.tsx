import { useEffect, useRef, useState } from 'react'
import { DownloadSimple, Printer, QrCode } from '@phosphor-icons/react'
import { Dialog } from './Dialog'
import { Button } from './ui'
import { loadBuildingQrExport, createRoomQrSheet, type RoomQrExport } from '../lib/roomQrExport'
import { downloadText } from '../lib/image'
import { printDocument } from '../lib/print'
import type { Building } from '../hooks/useStaffData'

export function BuildingQrExportDialog({ building, onClose }: { building: Building; onClose: () => void }) {
  const [result, setResult] = useState<RoomQrExport | null>(null)
  const [busy, setBusy] = useState(false)
  const [printing, setPrinting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const version = useRef(0)
  const printFocus = useRef<HTMLElement | null>(null)
  useEffect(() => () => { version.current++ }, [])
  useEffect(() => {
    if (!printing && printFocus.current) {
      if (printFocus.current.isConnected) printFocus.current.focus()
      printFocus.current = null
    }
  }, [printing])
  const generate = async () => {
    const current = ++version.current
    setBusy(true); setError(null); setResult(null); setProgress({ done: 0, total: 0 })
    try {
      const next = await loadBuildingQrExport(building.id, (done, total) => { if (current === version.current) setProgress({ done, total }) }, () => current !== version.current)
      if (current === version.current) setResult(next)
    } catch (e) { if (current === version.current) setError((e as Error).message) }
    finally { if (current === version.current) setBusy(false) }
  }
  const complete = !!result?.items.length && !result.failures.length && !busy
  const sheet = () => createRoomQrSheet(building.name, result!.items)
  const print = async () => {
    printFocus.current = document.activeElement as HTMLElement | null
    setPrinting(true); setError(null)
    try { await printDocument(sheet()) } catch (e) { setError((e as Error).message) }
    finally { setPrinting(false) }
  }
  return <Dialog title={`Export room QR codes · ${building.name}`} onClose={onClose} wide>
    <p className="text-sm leading-relaxed text-ink-soft">All active rooms on every floor.</p>
    <div className="my-5 flex flex-wrap gap-3">
      <Button disabled={busy || printing} onClick={() => void generate()}><QrCode size={18} />{busy ? 'Preparing QR codes…' : result || error ? 'Generate again' : 'Generate QR sheet'}</Button>
      <Button variant="outline" disabled={!complete || printing} onClick={() => {
        setError(null)
        try { downloadText(`${building.code}-room-qr-codes.html`, `<!doctype html>\n${sheet().documentElement.outerHTML}`, 'text/html;charset=utf-8') } catch (e) { setError((e as Error).message) }
      }}><DownloadSimple size={18} />Download QR sheet</Button>
      <Button variant="outline" disabled={!complete || printing} onClick={() => void print()}><Printer size={18} />{printing ? 'Opening print preview…' : 'Print / Save PDF'}</Button>
    </div>
    {busy && <div role="status" className="mb-4 space-y-2"><p className="text-sm">{progress.total ? `Prepared ${progress.done} of ${progress.total} rooms` : 'Loading building rooms…'}</p><progress className="h-2 w-full accent-primary" aria-label="QR preparation progress" value={progress.done} max={progress.total || 1} /></div>}
    {error && <p role="alert" className="mb-4 rounded-xl bg-danger/10 p-3 text-sm text-danger">{error}</p>}
    {result && !result.total && <p className="rounded-xl bg-surface-muted p-4 text-sm">No active rooms in this building.</p>}
    {!!result?.failures.length && <div role="alert" className="mb-5 rounded-xl bg-danger/10 p-4 text-sm"><p className="font-semibold">The sheet is incomplete. Generate again before exporting.</p><ul className="mt-2 list-inside list-disc">{result.failures.map(f => <li key={f.code}>{f.code}: {f.message}</li>)}</ul></div>}
    {!!result?.items.length && <><p className="mb-4 text-sm text-ink-soft">{result.items.length} of {result.total} room codes prepared. Download a standalone HTML sheet or use Print / Save PDF.</p><div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-3">{result.items.map(item => <article key={item.id} className="min-w-0 rounded-xl border border-line p-4 text-center"><h3 className="break-words text-lg font-semibold">{item.code}</h3><p className="break-words text-sm text-ink-soft">{item.name}</p><p className="mt-1 text-xs text-ink-soft">{item.floor}</p><img src={item.image} alt={`QR code for ${item.code}`} className="mx-auto my-2 aspect-square w-full max-w-[180px]" /><p className="text-sm">Typed code: <strong className="tracking-widest">{item.shortCode}</strong></p></article>)}</div></>}
  </Dialog>
}
