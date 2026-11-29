// Stage 7: compares what the PDF says (extracted) with what the import holds (imported), cell by cell.
import type { ExtractedPage } from './pdfGrid'
import type { MatchedClass } from './importMatch'
import { cleanText } from './importMatch.ts'

export type DiffKind = 'changed' | 'moved' | 'missing' | 'extra'
export type DiffField = 'day' | 'time' | 'subject' | 'room' | 'instructor' | 'class'
export type Diff = { page: number; cellKey: string; kind: DiffKind; field: DiffField; extracted: string; imported: string }

const DAY = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], DAY_NUM: Record<string, number> = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 }
const squash = (s: string | null | undefined) => (s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
const personWords = (s: string | null | undefined) => (s ?? '').toLowerCase().replace(/\b(mr|ms|mrs|dr|engr|prof)\.?\s+/g, '').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 1).join(' ')
const days = (d: number[]) => d.map((x) => DAY[x]).join(', ')
const span = (c: { start: string; end: string }) => `${c.start}–${c.end}`

// roomCode turns a room id into its code ("GA-309") so it can be compared with the printed room ("GA 309").
// roomName lets a room answer to the name printed on the schedule (GA-310 is printed "GA Complab"), so that is not a change.
export function diffImport(pages: ExtractedPage[], imported: MatchedClass[], roomCode: (id: string) => string | undefined, roomName?: (id: string) => string | undefined): Diff[] {
  const out: Diff[] = []
  const byKey = new Map(imported.map((c) => [c.cellKey, c]))
  const known = new Set<string>()
  for (const p of pages) {
    for (const e of p.classes) {
      known.add(e.cellKey)
      const i = byKey.get(e.cellKey)
      const eDays = e.days.map((d) => DAY_NUM[d])
      if (!i) { out.push({ page: p.page, cellKey: e.cellKey, kind: 'missing', field: 'class', extracted: `${cleanText(e.subjectText)} · ${days(eDays)} ${span(e)}`, imported: '' }); continue }
      if (eDays.join() !== i.days.join()) out.push({ page: p.page, cellKey: e.cellKey, kind: 'moved', field: 'day', extracted: days(eDays), imported: days(i.days) })
      if (e.start !== i.start || e.end !== i.end) out.push({ page: p.page, cellKey: e.cellKey, kind: 'moved', field: 'time', extracted: span(e), imported: span(i) })
      if (i.kind === 'practicum') continue
      const subj = i.subjectTitle ?? i.subjectText
      if (squash(cleanText(e.subjectText)) !== squash(subj)) out.push({ page: p.page, cellKey: e.cellKey, kind: 'changed', field: 'subject', extracted: cleanText(e.subjectText), imported: subj })
      const room = i.roomId ? roomCode(i.roomId) ?? '' : i.roomText ?? ''
      const printed = squash(e.roomText), sameRoom = printed === squash(room) || (!!i.roomId && printed.length >= 2 && squash(roomName?.(i.roomId)).includes(printed))
      if (!sameRoom) out.push({ page: p.page, cellKey: e.cellKey, kind: 'changed', field: 'room', extracted: e.roomText ?? '', imported: room })
    }
    // Instructors are printed once per subject in the page's subject table.
    for (const l of p.legend) {
      const i = imported.find((c) => c.page === p.page && c.subjectCode === l.code)
      if (i && l.instructor && personWords(l.instructor) !== personWords(i.instructor)) out.push({ page: p.page, cellKey: `p${p.page}:legend:${l.code}`, kind: 'changed', field: 'instructor', extracted: l.instructor, imported: i.instructor ?? '' })
    }
  }
  for (const i of imported) if (!known.has(i.cellKey)) out.push({ page: i.page, cellKey: i.cellKey, kind: 'extra', field: 'class', extracted: '', imported: `${i.subjectTitle ?? i.subjectText} · ${days(i.days)} ${span(i)}` })
  return out
}

// Strongest mark per cell for the redrawn page: a failed check beats a moved block, which beats an unsure value.
export type CellMark = 'red' | 'orange' | 'purple' | 'yellow' | 'green' | 'missing'
const RANK: CellMark[] = ['red', 'missing', 'purple', 'orange', 'yellow', 'green']
export function cellMarks(diffs: Diff[], issues: { cell_key: string; severity: 'red' | 'yellow' }[], resolved: Set<string> = new Set()): Map<string, CellMark> {
  const m = new Map<string, CellMark>()
  const put = (k: string, v: CellMark) => { const cur = m.get(k); if (!cur || RANK.indexOf(v) < RANK.indexOf(cur)) m.set(k, v) }
  for (const i of issues) put(i.cell_key, i.severity)
  for (const d of diffs) put(d.cellKey, d.kind === 'missing' ? 'missing' : d.kind === 'extra' ? 'purple' : d.kind === 'moved' ? 'orange' : 'yellow')
  for (const k of resolved) if (!issues.some((i) => i.cell_key === k && i.severity === 'red')) m.set(k, 'green')
  return m
}
