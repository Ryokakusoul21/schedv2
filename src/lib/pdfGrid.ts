// Line-based reader for printed class schedules: rebuilds the grid from drawn borders, never guesses from text alone.
// Coordinates are page points with the origin at the top-left corner.

export type Box = { x0: number; y0: number; x1: number; y1: number }
export type Word = Box & { text: string }
export type HLine = { x0: number; x1: number; y: number }
export type VLine = { x: number; y0: number; y1: number }
export type PageInput = { width: number; height: number; words: Word[]; hlines: HLine[]; vlines: VLine[] }

export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const
export type Day = (typeof DAYS)[number]
const DAY_WORDS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY']

export type ExtractedClass = {
  cellKey: string; days: Day[]; start: string; end: string; text: string
  subjectText: string; roomText: string | null; box: Box
}
export type LegendRow = { code: string; title: string; units: number | null; instructor: string | null }
export type ExtractedPage = {
  page: number; width: number; height: number
  program: string | null; year: string | null; section: string | null; adviser: string | null; students: number | null
  legend: LegendRow[]; classes: ExtractedClass[]; warnings: string[]
  grid: Grid | null
}
// The printed timetable: day columns and the border of every time row (minutes from midnight).
export type Grid = { timeX: number; cols: { day: Day; l: number; r: number }[]; rows: { y: number; min: number }[]; legendTop: number }

const TIME = /^\d{1,2}:\d\d$/
const cx = (b: Box) => (b.x0 + b.x1) / 2
const cy = (b: Box) => (b.y0 + b.y1) / 2

// Joins words row by row (top to bottom, left to right) into one string.
function joinWords(ws: Word[]): string {
  const rows: Word[][] = []
  for (const w of [...ws].sort((a, b) => cy(a) - cy(b) || a.x0 - b.x0)) {
    const r = rows.find((row) => Math.abs(cy(row[0]) - cy(w)) < 2.5)
    if (r) r.push(w); else rows.push([w])
  }
  return rows.map((r) => r.sort((a, b) => a.x0 - b.x0).map((w) => w.text).join(' ')).join(' ').replace(/\s+/g, ' ').trim()
}

// Splits "Subject (Room GA 309)" into its two printed parts.
export function splitCell(text: string): { subjectText: string; roomText: string | null } {
  const m = /^(.*?)\s*\(\s*Room\s+(.+?)\s*\)\s*$/i.exec(text)
  return m ? { subjectText: m[1].trim(), roomText: m[2].trim() } : { subjectText: text.trim(), roomText: null }
}

const toMinutes = (s: string) => { const [h, m] = s.split(':').map(Number); return h * 60 + m }
const hhmm = (v: number) => `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`

function readHeader(lines: string[]) {
  const get = (label: string) => {
    const l = lines.find((x) => new RegExp('^' + label + '\\s*:').test(x))
    return l ? l.replace(/^[^:]*:\s*/, '').trim() || null : null
  }
  const n = get('No\\. of Students')
  return { program: get('Course'), year: get('Year'), section: get('Section'), adviser: get('Adviser'), students: n && /^\d+$/.test(n) ? Number(n) : null }
}

// Groups all words on the page into printed lines (used for the header block).
function textLines(ws: Word[]): string[] {
  const rows: Word[][] = []
  for (const w of [...ws].sort((a, b) => cy(a) - cy(b) || a.x0 - b.x0)) {
    const r = rows.find((row) => Math.abs(cy(row[0]) - cy(w)) < 2.5)
    if (r) r.push(w); else rows.push([w])
  }
  return rows.map((r) => r.sort((a, b) => a.x0 - b.x0).map((w) => w.text).join(' ').replace(/\s*:\s*/, ' : ').replace(/\s+/g, ' ').trim())
}

function readLegend(ws: Word[], below: number): LegendRow[] {
  const find = (t: string) => ws.find((w) => w.text === t && w.y0 > below)
  const code = find('CODE'), subj = find('SUBJ'), title = find('TITLE'), units = find('UNITS'), inst = find('INSTRUCTOR/S')
  if (!code || !subj || !title || !units || !inst) return []
  const edges = [subj.x0 - 30, (subj.x1 + title.x0) / 2 - 60, units.x0 - 15, inst.x0 - 40, Infinity]
  const rows = new Map<number, Word[]>()
  for (const w of ws) {
    if (w.y0 <= code.y1 + 1 || w.y0 > code.y1 + 220) continue
    const key = [...rows.keys()].find((k) => Math.abs(k - cy(w)) < 2.5) ?? cy(w)
    rows.set(key, [...(rows.get(key) ?? []), w])
  }
  const out: LegendRow[] = []
  for (const [, r] of [...rows].sort((a, b) => a[0] - b[0])) {
    const parts = ['', '', '', '']
    for (const w of r.sort((a, b) => a.x0 - b.x0)) {
      const k = edges.findIndex((e, i) => w.x0 >= e && w.x0 < edges[i + 1])
      if (k >= 0 && k < 4) parts[k] = (parts[k] + ' ' + w.text).trim()
    }
    if (!/^[A-Z]+\d/.test(parts[0])) continue
    out.push({ code: parts[0], title: parts[1], units: /^\d+$/.test(parts[2]) ? Number(parts[2]) : null, instructor: parts[3] || null })
  }
  return out
}

export function readPage(pageNo: number, p: PageInput): ExtractedPage {
  const warnings: string[] = []
  const lines = textLines(p.words)
  const head = readHeader(lines)
  const base: ExtractedPage = { page: pageNo, width: p.width, height: p.height, ...head, legend: [], classes: [], warnings, grid: null }
  const timeHdr = p.words.find((w) => w.text === 'TIME')
  const dayHdr = DAY_WORDS.map((d) => p.words.find((w) => w.text === d))
  if (!timeHdr || dayHdr.some((d) => !d)) { warnings.push('No schedule grid found on this page'); return base }
  const mids = dayHdr.map((d) => cx(d!))
  const cols = mids.map((m, i) => ({
    day: DAYS[i],
    l: i ? (mids[i - 1] + m) / 2 : m - (mids[1] - mids[0]) / 2,
    r: i < 5 ? (m + mids[i + 1]) / 2 : m + (m - mids[4]) / 2,
  }))

  // Time rows: start labels sit left of "TIME", end labels between it and Monday.
  const isTime = (w: Word) => TIME.test(w.text) && w.y0 > timeHdr.y1
  const starts = p.words.filter((w) => isTime(w) && w.x0 < timeHdr.x0).sort((a, b) => a.y0 - b.y0)
  const ends = p.words.filter((w) => isTime(w) && w.x0 >= timeHdr.x0 && w.x1 <= cols[0].l).sort((a, b) => a.y0 - b.y0)
  const tl = [...new Set(p.hlines.filter((h) => h.x0 < timeHdr.x0 + 5 && h.x1 > timeHdr.x0 + 5 && h.y > timeHdr.y0).map((h) => Math.round(h.y * 10) / 10))].sort((a, b) => a - b)
  if (!starts.length || !ends.length || !tl.length) { warnings.push('Time column could not be read'); return base }
  const above = (y: number) => Math.max(...tl.filter((v) => v <= y + 1))
  const bottom = Math.min(...tl.filter((v) => v > ends[ends.length - 1].y0), Math.max(...tl))
  const labels: [number, string][] = [...starts.map((w) => [above(w.y0), w.text] as [number, string]), [bottom, ends[ends.length - 1].text]]
  const rowb: [number, number][] = []
  let prev = 0
  for (const [y, s] of labels) { let v = toMinutes(s); while (v < prev) v += 720; prev = v; rowb.push([y, v]) }
  const timeAt = (y: number) => {
    const b = rowb.reduce((a, c) => (Math.abs(c[0] - y) < Math.abs(a[0] - y) ? c : a))
    if (Math.abs(b[0] - y) > 2) warnings.push(`A block edge at ${y.toFixed(1)} does not line up with a time row`)
    return b[1]
  }
  const top = rowb[0][0]

  // One raw block per column segment between two full-width borders that holds text.
  type Raw = { col: number; y0: number; y1: number; words: Word[] }
  const raws: Raw[] = []
  cols.forEach((c, ci) => {
    const ys = [...new Set(p.hlines.filter((h) => h.x0 <= c.l + 6 && h.x1 >= c.r - 6 && h.y >= top - 1 && h.y <= bottom + 1).map((h) => Math.round(h.y * 10) / 10))].sort((a, b) => a - b)
    for (let i = 0; i + 1 < ys.length; i++) {
      const ws = p.words.filter((w) => cx(w) > c.l && cx(w) < c.r && cy(w) > ys[i] && cy(w) < ys[i + 1])
      if (ws.length) raws.push({ col: ci, y0: ys[i], y1: ys[i + 1], words: ws })
    }
    // A block spanning several days has no full-width borders inside this column; read it from the grid edges.
    if (ys.length < 2) {
      const ws = p.words.filter((w) => cx(w) > c.l && cx(w) < c.r && cy(w) > top && cy(w) < bottom)
      if (ws.length) raws.push({ col: ci, y0: top, y1: bottom, words: ws })
    }
  })

  // A vertical border separates two columns over a block's height; without one, the block spans both days.
  // Borders are drawn in short pieces per row, so join the pieces before checking they cover the block.
  const hasWall = (x: number, y0: number, y1: number) => {
    let reach = y0 + 3
    for (const v of p.vlines.filter((v) => Math.abs(v.x - x) < 6).sort((a, b) => a.y0 - b.y0)) if (v.y0 <= reach + 2 && v.y1 > reach) reach = v.y1
    return reach >= y1 - 3
  }
  const merged = new Set<Raw>()
  for (const r of raws) {
    if (merged.has(r)) continue
    let a = r.col, b = r.col
    while (a > 0 && !hasWall(cols[a].l, r.y0, r.y1)) a--
    while (b < 5 && !hasWall(cols[b].r, r.y0, r.y1)) b++
    const group = raws.filter((o) => o.col >= a && o.col <= b && Math.abs(o.y0 - r.y0) < 2 && Math.abs(o.y1 - r.y1) < 2)
    group.forEach((g) => merged.add(g))
    const words = group.flatMap((g) => g.words)
    const text = joinWords(words)
    const s = timeAt(r.y0), e = timeAt(r.y1)
    if (e <= s) { warnings.push(`Block "${text}" has no length`); continue }
    const days = DAYS.slice(a, b + 1) as Day[]
    base.classes.push({
      cellKey: `p${pageNo}:${days[0]}:${hhmm(s).replace(':', '')}`, days, start: hhmm(s), end: hhmm(e), text, ...splitCell(text),
      box: { x0: cols[a].l, x1: cols[b].r, y0: r.y0, y1: r.y1 },
    })
  }
  base.classes.sort((x, y) => DAYS.indexOf(x.days[0]) - DAYS.indexOf(y.days[0]) || x.start.localeCompare(y.start))
  base.legend = readLegend(p.words, bottom)
  const legendHdr = p.words.find((w) => w.text === 'CODE' && w.y0 > bottom)
  base.grid = { timeX: Math.min(...p.hlines.filter((h) => Math.abs(h.y - top) < 1).map((h) => h.x0), cols[0].l), cols, rows: rowb.map(([y, min]) => ({ y, min })), legendTop: legendHdr ? legendHdr.y0 - 4 : bottom + 20 }
  return base
}

// Minimal pdf.js shapes used below, so this file does not import pdf.js itself.
type PdfTextItem = { str: string; transform: number[]; width: number; height: number }
type PdfPage = {
  view: number[]
  getTextContent(): Promise<{ items: unknown[] }>
  getOperatorList(): Promise<{ fnArray: number[]; argsArray: unknown[] }>
}

// Collects words and border lines from one pdf.js page. Words are split from text runs by character position.
export async function collectPage(page: PdfPage, OPS: Record<string, number>): Promise<PageInput> {
  const [, , w, h] = page.view
  const words: Word[] = []
  for (const it of (await page.getTextContent()).items as PdfTextItem[]) {
    if (!it.str || !it.str.trim() || !it.transform) continue
    const size = Math.hypot(it.transform[2], it.transform[3]) || it.height
    const x = it.transform[4], base = h - it.transform[5], per = it.width / it.str.length
    for (const m of it.str.matchAll(/\S+/g)) {
      const x0 = x + m.index! * per
      words.push({ text: m[0], x0, x1: x0 + m[0].length * per, y0: base - size * 0.8, y1: base + size * 0.2 })
    }
  }
  const hlines: HLine[] = [], vlines: VLine[] = []
  const paint = new Set([OPS.fill, OPS.eoFill, OPS.stroke, OPS.fillStroke, OPS.eoFillStroke, OPS.closeStroke, OPS.closeFillStroke, OPS.closeEOFillStroke])
  const ops = await page.getOperatorList()
  ops.fnArray.forEach((fn, i) => {
    if (fn !== OPS.constructPath) return
    const args = ops.argsArray[i] as [number, ArrayLike<number>[] | null, unknown]
    if (!paint.has(args[0]) || !args[1]?.[0]) return
    // Path data: 0 moveTo(x,y), 1 lineTo(x,y), 2 curveTo(6 numbers), 3 quadraticCurveTo(4 numbers), 4 closePath.
    const d = args[1][0]
    let xs: number[] = [], ys: number[] = []
    const flush = () => {
      if (xs.length > 1) {
        const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), h - Math.max(...ys), h - Math.min(...ys)]
        if (y1 - y0 <= 1.6 && x1 - x0 > 3) hlines.push({ x0, x1, y: (y0 + y1) / 2 })
        else if (x1 - x0 <= 1.6 && y1 - y0 > 3) vlines.push({ x: (x0 + x1) / 2, y0, y1 })
      }
      xs = []; ys = []
    }
    for (let k = 0; k < d.length;) {
      const op = d[k++]
      if (op === 0) { flush(); xs.push(d[k]); ys.push(d[k + 1]); k += 2 }
      else if (op === 1) { xs.push(d[k]); ys.push(d[k + 1]); k += 2 }
      else if (op === 2) { xs.push(d[k + 4]); ys.push(d[k + 5]); k += 6 }
      else if (op === 3) { xs.push(d[k + 2]); ys.push(d[k + 3]); k += 4 }
      else flush()
    }
    flush()
  })
  return { width: w, height: h, words, hlines, vlines }
}
