// Stage 6: draws imported classes back onto the original page's grid, so a correct class lands exactly where it was printed.
import type { ExtractedPage, Grid } from './pdfGrid'
import type { MatchedClass } from './importMatch'

export type Mark = 'red' | 'yellow' | 'green' | 'orange' | 'purple' | 'missing'
export type SheetBlock = { cellKey: string; x0: number; y0: number; x1: number; y1: number; lines: string[] }
export type Sheet = {
  page: number; width: number; height: number; grid: Grid
  header: string[]; blocks: SheetBlock[]; legend: string[][]
}

const DAY_COL = ['', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const min = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
const clock = (m: number) => `${(Math.floor(m / 60) % 12) || 12}:${String(m % 60).padStart(2, '0')}`

// Page position of a time: exact on a row border, proportional inside a row, clamped to the grid.
export function yAt(g: Grid, m: number): number {
  const r = g.rows
  if (m <= r[0].min) return r[0].y
  for (let i = 1; i < r.length; i++) if (m <= r[i].min) return r[i - 1].y + ((m - r[i - 1].min) / (r[i].min - r[i - 1].min)) * (r[i].y - r[i - 1].y)
  return r[r.length - 1].y
}

// Consecutive days become one box (a block across Monday to Friday); gaps start a new box.
function runs(days: number[]): number[][] {
  const out: number[][] = []
  for (const d of [...days].sort((a, b) => a - b)) { const last = out[out.length - 1]; if (last && d === last[last.length - 1] + 1) last.push(d); else out.push([d]) }
  return out
}

export function layoutSheet(page: ExtractedPage, classes: MatchedClass[], roomCode: (id: string) => string | undefined): Sheet | null {
  const g = page.grid
  if (!g) return null
  const blocks: SheetBlock[] = []
  for (const c of classes.filter((x) => x.page === page.page)) {
    const room = c.kind === 'practicum' ? null : c.roomId ? roomCode(c.roomId) ?? c.roomText : c.roomText
    const lines = [c.subjectTitle ?? c.subjectText, ...(room ? [`(Room ${room})`] : [])]
    for (const run of runs(c.days)) {
      const a = g.cols.find((x) => x.day === DAY_COL[run[0]]), b = g.cols.find((x) => x.day === DAY_COL[run[run.length - 1]])
      if (!a || !b) continue
      blocks.push({ cellKey: c.cellKey, x0: a.l, x1: b.r, y0: yAt(g, min(c.start)), y1: yAt(g, min(c.end)), lines })
    }
  }
  // Printed classes the import no longer has stay visible as dashed outlines where they were printed.
  const have = new Set(classes.map((c) => c.cellKey))
  for (const c of page.classes) if (!have.has(c.cellKey)) blocks.push({ cellKey: c.cellKey, ...c.box, lines: [c.subjectText] })
  const header = [
    page.program && `Course : ${page.program}`, page.year && `Year : ${page.year}`, page.section && `Section : ${page.section}`,
    page.adviser && `Adviser : ${page.adviser}`, page.students != null && `No. of Students : ${page.students}`,
  ].filter((x): x is string => !!x)
  const legend = page.legend.map((l) => [l.code, l.title, l.units == null ? '' : String(l.units), l.instructor ?? ''])
  return { page: page.page, width: page.width, height: page.height, grid: g, header, blocks, legend }
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

// Greedy word wrap using an average character width; good enough for review, not for typesetting.
function wrap(text: string, width: number, size: number): string[] {
  const max = Math.max(4, Math.floor(width / (size * 0.5)))
  const out: string[] = []
  let line = ''
  for (const w of text.split(' ')) { if (line && (line + ' ' + w).length > max) { out.push(line); line = w } else line = line ? line + ' ' + w : w }
  if (line) out.push(line)
  return out
}

const FILL: Record<Mark, string> = { red: '#FDECEC', yellow: '#FFF5D9', green: '#E8F6EF', orange: '#FFFFFF', purple: '#F1ECFD', missing: '#F8FAFC' }
const STROKE: Record<Mark, string> = { red: '#DC4C4C', yellow: '#B7790D', green: '#16A36A', orange: '#E8833A', purple: '#7C4DDB', missing: '#94A3B8' }

// A standalone SVG of the sheet, in page points, so it overlays the original page image one to one.
export function sheetSvg(s: Sheet, marks: Map<string, Mark> = new Map(), numbers: Map<string, number> = new Map()): string {
  const g = s.grid, top = g.rows[0].y, bottom = g.rows[g.rows.length - 1].y, right = g.cols[g.cols.length - 1].r
  const o: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s.width} ${s.height}" width="${s.width}" height="${s.height}" font-family="Arial, Helvetica, sans-serif" fill="#152238">`,
    `<rect width="${s.width}" height="${s.height}" fill="#fff"/>`]
  s.header.forEach((h, i) => o.push(`<text x="${g.timeX + 30}" y="${top - 70 + i * 11}" font-size="8.5" font-weight="700">${esc(h)}</text>`))
  const days = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY']
  g.cols.forEach((c, i) => o.push(`<text x="${(c.l + c.r) / 2}" y="${top - 4}" font-size="8" font-weight="700" text-anchor="middle">${days[i]}</text>`))
  o.push(`<text x="${(g.timeX + g.cols[0].l) / 2}" y="${top - 4}" font-size="8" font-weight="700" text-anchor="middle">TIME</text>`)
  const mid = (g.timeX + g.cols[0].l) / 2
  for (let i = 0; i + 1 < g.rows.length; i++) {
    const y = (g.rows[i].y + g.rows[i + 1].y) / 2 + 3
    o.push(`<text x="${(g.timeX + mid) / 2}" y="${y}" font-size="7" text-anchor="middle">${clock(g.rows[i].min)}</text>`, `<text x="${(mid + g.cols[0].l) / 2}" y="${y}" font-size="7" text-anchor="middle">${clock(g.rows[i + 1].min)}</text>`)
  }
  for (const r of g.rows) o.push(`<line x1="${g.timeX}" x2="${right}" y1="${r.y}" y2="${r.y}" stroke="#94A3B8" stroke-width="0.5"/>`)
  for (const x of [g.timeX, mid, ...g.cols.map((c) => c.l), right]) o.push(`<line x1="${x}" x2="${x}" y1="${top}" y2="${bottom}" stroke="#94A3B8" stroke-width="0.5"/>`)
  for (const b of s.blocks) {
    const m = marks.get(b.cellKey)
    o.push(`<g data-cell="${esc(b.cellKey)}"><rect x="${b.x0}" y="${b.y0}" width="${b.x1 - b.x0}" height="${b.y1 - b.y0}" fill="${m ? FILL[m] : '#fff'}" stroke="${m ? STROKE[m] : '#152238'}" stroke-width="${m ? 1.5 : 0.8}"${m === 'orange' || m === 'missing' ? ' stroke-dasharray="3 2"' : ''}/>`)
    const size = b.x1 - b.x0 > 200 ? 13 : 8
    const lines = b.lines.flatMap((l) => wrap(l, b.x1 - b.x0 - 6, size))
    const y = (b.y0 + b.y1) / 2 - ((lines.length - 1) * size * 1.15) / 2 + size * 0.35
    lines.forEach((l, i) => o.push(`<text${m === 'missing' ? ' fill="#94A3B8"' : ''} x="${(b.x0 + b.x1) / 2}" y="${y + i * size * 1.15}" font-size="${size}"${size > 8 ? ' font-weight="700"' : ''} text-anchor="middle">${esc(l)}</text>`))
    const n = numbers.get(b.cellKey)
    if (n) o.push(badge(b.x0 + 7, b.y0 + 7, n, m ? STROKE[m] : '#203764'))
    o.push('</g>')
  }
  const lx = [g.cols[0].l - 20, g.cols[0].l + 40, g.cols[3].l + 30, g.cols[4].l + 10]
  const ly = g.legendTop + 10
  o.push(...['SUBJ CODE', 'SUBJECT TITLE', 'UNITS', 'INSTRUCTOR/S'].map((h, i) => `<text x="${lx[i]}" y="${ly}" font-size="7.5" font-weight="700">${h}</text>`))
  s.legend.forEach((r, j) => r.forEach((v, i) => o.push(`<text x="${lx[i]}" y="${ly + 11 * (j + 1)}" font-size="7.5">${esc(v)}</text>`)))
  o.push('</svg>')
  return o.join('\n')
}

// Numbered circle that ties a cell on either page to its row in the report table.
const badge = (x: number, y: number, n: number, color: string) =>
  `<g><circle cx="${x}" cy="${y}" r="6" fill="${color}"/><text x="${x}" y="${y + 2.6}" font-size="7" font-weight="700" fill="#fff" text-anchor="middle">${n}</text></g>`

// Transparent layer with the same numbers, laid over the image of the original page.
export function badgeSvg(page: { width: number; height: number; classes: { cellKey: string; box: { x0: number; y0: number; x1: number; y1: number } }[] }, numbers: Map<string, number>, marks: Map<string, Mark> = new Map()): string {
  const o = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${page.width} ${page.height}" font-family="Arial, Helvetica, sans-serif">`]
  for (const c of page.classes) {
    const n = numbers.get(c.cellKey)
    if (!n) continue
    const color = STROKE[marks.get(c.cellKey) ?? 'yellow']
    o.push(`<rect x="${c.box.x0}" y="${c.box.y0}" width="${c.box.x1 - c.box.x0}" height="${c.box.y1 - c.box.y0}" fill="none" stroke="${color}" stroke-width="1.5"/>`, badge(c.box.x0 + 7, c.box.y0 + 7, n, color))
  }
  o.push('</svg>')
  return o.join('\n')
}
