// Stage 8: rows for the import comparison report (PrintSheet) and the numbers shared with the side-by-side pages.
import type { ExtractedPage } from './pdfGrid'
import type { Diff } from './importDiff'
import type { PrintColumn } from '../components/PrintSheet'
import type { PrintRow } from './printRows'

export type ReportIssue = { page: number; cell_key: string; field: string; severity: 'red' | 'yellow'; message: string; extracted_value: string; imported_value: string | null; status?: 'open' | 'resolved' | 'dismissed'; resolution?: string | null }
export type ReportChange = { at: string; who: string; what: string }
export type ReportItem = { n: number; cellKey: string; when: string; field: string; extracted: string; imported: string; problem: string; severity: 'red' | 'yellow' | 'change'; status: string }
export type ReportSection = { page: number; section: string; red: number; yellow: number; changes: number; items: ReportItem[] }
export type Report = { title: string; meta: string[]; columns: PrintColumn[]; rows: PrintRow[]; sections: ReportSection[]; numbers: Map<number, Map<string, number>> }

const DAY: Record<string, string> = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat' }
const clock = (t: string) => { const h = Number(t.slice(0, 2)); return `${h % 12 || 12}:${t.slice(3)}` }
const FIELD: Record<string, string> = { day: 'Day', time: 'Time', subject: 'Subject', room: 'Room', instructor: 'Instructor', capacity: 'Class size', class: 'Class', section: 'Section', other: 'Other' }
const STATUS: Record<string, string> = { open: 'Open', resolved: 'Fixed', dismissed: 'Kept as printed' }

// "Wed 7:30–10:30" for a grid cell, "Subject table" for an instructor or units row, "Whole section" for class size.
export function where(p: ExtractedPage, key: string): string {
  const c = p.classes.find((x) => x.cellKey === key)
  if (c) return `${c.days.map((d) => DAY[d]).join('–')} ${clock(c.start)}–${clock(c.end)}`
  if (key.includes(':legend:')) return `Subject table · ${key.split(':').pop()}`
  if (key.endsWith(':section')) return 'Whole section'
  return 'Added class'
}

export function buildReport(pages: ExtractedPage[], issues: ReportIssue[], diffs: Diff[], opts: { final?: boolean; changes?: ReportChange[]; file?: string } = {}): Report {
  const sections: ReportSection[] = []
  const numbers = new Map<number, Map<string, number>>()
  for (const p of pages) {
    const items: Omit<ReportItem, 'n'>[] = []
    for (const i of issues.filter((x) => x.page === p.page)) {
      const d = diffs.find((x) => x.cellKey === i.cell_key && (x.field === i.field || (i.field === 'time' && x.field === 'day')))
      items.push({ cellKey: i.cell_key, when: where(p, i.cell_key), field: FIELD[i.field] ?? i.field, extracted: d?.extracted ?? i.extracted_value, imported: d?.imported ?? i.imported_value ?? '',
        problem: i.message, severity: i.severity, status: opts.final ? (STATUS[i.status ?? 'open'] + (i.resolution ? ` · ${i.resolution}` : '')) : STATUS[i.status ?? 'open'] })
    }
    // Differences no check explains (a value the head changed, a class removed or added) are listed as changes.
    for (const d of diffs.filter((x) => x.page === p.page)) {
      if (items.some((x) => x.cellKey === d.cellKey && (x.field === FIELD[d.field] || (d.field === 'day' && x.field === 'Time')))) continue
      const what = { missing: 'Not in the import', extra: 'Not in the PDF', moved: d.field === 'day' ? 'Day changed' : 'Time changed', changed: `${FIELD[d.field]} changed` }[d.kind]
      items.push({ cellKey: d.cellKey, when: where(p, d.cellKey), field: FIELD[d.field], extracted: d.extracted, imported: d.imported, problem: what, severity: 'change', status: '' })
    }
    if (!items.length) continue
    const rank = { red: 0, yellow: 1, change: 2 }
    items.sort((a, b) => rank[a.severity] - rank[b.severity] || a.when.localeCompare(b.when))
    // One number per cell, so a cell with two problems carries one mark on the page.
    const nums = new Map<string, number>()
    const numbered = items.map((x) => { if (!nums.has(x.cellKey)) nums.set(x.cellKey, nums.size + 1); return { ...x, n: nums.get(x.cellKey)! } })
    numbers.set(p.page, nums)
    sections.push({ page: p.page, section: (p.section ?? `Page ${p.page}`).replace(/\s*[–-]\s*/, '-'), items: numbered,
      red: numbered.filter((x) => x.severity === 'red').length, yellow: numbered.filter((x) => x.severity === 'yellow').length, changes: numbered.filter((x) => x.severity === 'change').length })
  }

  const label = { red: 'Must fix', yellow: 'Check', change: 'Change' }
  const columns: PrintColumn[] = [{ label: '#' }, { label: 'Day and time' }, { label: 'Field' }, { label: 'In the PDF' }, { label: 'Imported' }, { label: 'Problem' }, { label: opts.final ? 'Result' : 'Status' }]
  const rows: PrintRow[] = []
  for (const s of sections) {
    const counts = [s.red && `${s.red} must fix`, s.yellow && `${s.yellow} to check`, s.changes && `${s.changes} ${s.changes === 1 ? 'change' : 'changes'}`].filter(Boolean).join(' · ')
    rows.push({ kind: 'group', cells: [`${s.section} · ${counts}`] })
    for (const x of s.items) rows.push({ kind: 'row', cells: [x.n, x.when, x.field, x.extracted || '—', x.imported || '—', `${label[x.severity]}: ${x.problem}`, x.status] })
  }
  if (opts.changes?.length) {
    rows.push({ kind: 'group', cells: ['Change log'] })
    for (const c of opts.changes) rows.push({ kind: 'row', cells: ['', c.at, c.who, '', '', c.what, ''] })
  }
  const red = sections.reduce((a, s) => a + s.red, 0), yellow = sections.reduce((a, s) => a + s.yellow, 0)
  const meta = [opts.file, `${pages.length} sections`, `${pages.reduce((a, p) => a + p.classes.length, 0)} classes`, `${red} must fix`, `${yellow} to check`, `${sections.length} with problems`].filter((x): x is string => !!x)
  return { title: opts.final ? 'Schedule Import Comparison · Approved' : 'Schedule Import Comparison · Before Review', meta, columns, rows, sections, numbers }
}
