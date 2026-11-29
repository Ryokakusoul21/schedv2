import QRCode from 'qrcode'
import { supabase } from './supabase'
import { roomQrLink } from '../hooks/useStaffData'

export interface RoomQrLabel { id: string; code: string; name: string; floor: string; shortCode: string; image: string }
interface ExportRoom { id: string; code: string; name: string; floor_id: string; floor: number; short_code: string }
export interface RoomQrExport { items: RoomQrLabel[]; failures: { code: string; message: string }[]; total: number }

async function allActiveRooms(buildingId: string, cancelled: () => boolean): Promise<ExportRoom[]> {
  const rows: ExportRoom[] = []
  for (;;) {
    if (cancelled()) throw new DOMException('Export cancelled', 'AbortError')
    const { data, error, count } = await supabase.from('rooms')
      .select('id,code,name,floor_id,floor,short_code', { count: 'exact' })
      .eq('building_id', buildingId).eq('active', true).order('code').range(rows.length, rows.length + 199)
    if (error) throw error
    if (!data?.length) {
      if (count != null && rows.length < count) throw new Error('The room list changed while loading. Please generate again.')
      break
    }
    rows.push(...data as ExportRoom[])
    if (count != null ? rows.length >= count : data.length < 200) break
  }
  if (new Set(rows.map(r => r.id)).size !== rows.length) throw new Error('The room list changed while loading. Please generate again.')
  return rows
}

/** Fresh, building-scoped room snapshot. All active rooms are included, regardless of UI filters. */
export async function loadBuildingQrExport(buildingId: string, onProgress: (done: number, total: number) => void, cancelled: () => boolean): Promise<RoomQrExport> {
  const [rooms, floors] = await Promise.all([
    allActiveRooms(buildingId, cancelled),
    supabase.from('floors').select('id,name,level').eq('building_id', buildingId),
  ])
  if (floors.error) throw floors.error
  const floorMap = new Map((floors.data ?? []).map(f => [f.id, f]))
  const rows = [...rooms].sort((a, b) => (floorMap.get(a.floor_id)?.level ?? a.floor) - (floorMap.get(b.floor_id)?.level ?? b.floor) || a.code.localeCompare(b.code, undefined, { numeric: true }))
  const result: RoomQrExport = { items: [], failures: [], total: rows.length }
  onProgress(0, rows.length)
  // Limit RPC and QR-rendering work so large buildings stay responsive.
  for (let i = 0; i < rows.length; i += 4) {
    if (cancelled()) throw new DOMException('Export cancelled', 'AbortError')
    const batch = rows.slice(i, i + 4)
    const outcomes = await Promise.allSettled(batch.map(async room => {
      const path = await roomQrLink(room.id)
      const image = await QRCode.toDataURL(new URL(path, window.location.origin).href, { width: 640, margin: 4, color: { dark: '#152238', light: '#FFFFFF' } })
      return { id: room.id, code: room.code, name: room.name, floor: floorMap.get(room.floor_id)?.name ?? `Floor ${room.floor}`, shortCode: room.short_code, image }
    }))
    if (cancelled()) throw new DOMException('Export cancelled', 'AbortError')
    outcomes.forEach((outcome, index) => {
      if (outcome.status === 'fulfilled') result.items.push(outcome.value)
      else result.failures.push({ code: batch[index].code, message: outcome.reason?.message ?? 'QR code could not be prepared.' })
    })
    onProgress(Math.min(i + batch.length, rows.length), rows.length)
  }
  return result
}

/** Self-contained HTML: QR images are embedded, and user-entered labels stay text. */
export function createRoomQrSheet(buildingName: string, items: RoomQrLabel[]): Document {
  const doc = document.implementation.createHTMLDocument(`${buildingName} - Room QR codes`)
  doc.documentElement.lang = 'en'
  const meta = doc.createElement('meta'); meta.setAttribute('charset', 'utf-8'); doc.head.prepend(meta)
  const viewport = doc.createElement('meta'); viewport.name = 'viewport'; viewport.content = 'width=device-width, initial-scale=1'; doc.head.append(viewport)
  const style = doc.createElement('style')
  style.textContent = '@page{size:A4;margin:12mm}*{box-sizing:border-box}body{font-family:Arial,sans-serif;color:#152238;margin:24px auto;padding:0 16px;max-width:900px}h1{font-size:24px;margin:0 0 6px;overflow-wrap:anywhere}header p{color:#475569;font-size:14px;margin:0 0 24px}.sheet{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.label{border:1px solid #CBD5E1;border-radius:8px;padding:20px;text-align:center;break-inside:avoid;page-break-inside:avoid;overflow-wrap:anywhere}.label h2{font-size:22px;margin:0 0 6px}.label p{font-size:14px;line-height:1.5;margin:4px 0}.label img{display:block;width:50mm;max-width:100%;height:auto;margin:10px auto}.label strong{font-size:20px;letter-spacing:3px}@media(max-width:480px){.sheet{grid-template-columns:1fr}}@media print{body{margin:0;padding:0;max-width:none}.sheet{grid-template-columns:repeat(2,minmax(0,1fr));gap:6mm}.label{padding:5mm;border-radius:0}.label h2{font-size:18px}.label p{font-size:11px}.label strong{font-size:16px}}'
  style.textContent += '.list{width:100%;border-collapse:collapse;font-size:13px;margin:16px 0 0;break-after:page;-webkit-print-color-adjust:exact;print-color-adjust:exact}.list thead{display:table-header-group}.list th{background:#203764;color:#fff;text-align:left;padding:7px 9px}.list td{padding:7px 9px;border-bottom:1px solid #e2e8f0}.list tr{break-inside:avoid}.list tbody tr:nth-child(even) td{background:#eef2fa}'
  doc.head.append(style)
  const text = (parent: HTMLElement, tag: string, value: string) => { const el = doc.createElement(tag); el.textContent = value; parent.append(el); return el }
  const header = doc.createElement('header'); text(header, 'h1', buildingName); text(header, 'p', `${items.length} room QR ${items.length === 1 ? 'code' : 'codes'} · Scan a code to view room availability`); doc.body.append(header)
  // Page 1 is a table list of the rooms; the cut-out labels start on page 2.
  const list = doc.createElement('table'); list.className = 'list'
  const head = list.createTHead().insertRow()
  ;['Room', 'Name', 'Floor', 'Room code to type'].forEach(h => { const th = doc.createElement('th'); th.scope = 'col'; th.textContent = h; head.append(th) })
  const body = list.createTBody()
  items.forEach(item => { const tr = body.insertRow(); ;[item.code, item.name, item.floor, item.shortCode].forEach(v => { tr.insertCell().textContent = v }) })
  doc.body.append(list)
  const sheet = doc.createElement('main'); sheet.className = 'sheet'; doc.body.append(sheet)
  items.forEach(item => {
    const label = doc.createElement('article'); label.className = 'label'
    text(label, 'h2', item.code); text(label, 'p', item.name); text(label, 'p', `${buildingName} · ${item.floor}`)
    const img = doc.createElement('img'); img.src = item.image; img.alt = `QR code for ${item.code}`; label.append(img)
    text(label, 'p', 'Or enter this room code:'); text(label, 'strong', item.shortCode)
    sheet.append(label)
  })
  return doc
}
