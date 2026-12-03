// Stage 5: checks the matched import within each section and across all sections. Never changes data, only reports.
import type { ExtractedPage } from './pdfGrid'
import type { MatchedClass } from './importMatch'

export type CheckCode = 'hours_units_mismatch' | 'legend_not_in_grid' | 'section_overlap' | 'over_capacity' | 'room_conflict' | 'instructor_conflict'
export type CheckIssue = {
  page: number; cell_key: string; field: 'time' | 'subject' | 'capacity' | 'room' | 'instructor'; severity: 'red' | 'yellow'
  code: CheckCode; message: string; extracted_value: string; imported_value: string | null; suggestions: string[]
}
export type RoomCap = { id: string; code: string; capacity: number }

const DAY = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const min = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
const fmt = (t: string) => { const h = Number(t.slice(0, 2)); return `${h % 12 || 12}:${t.slice(3)} ${h < 12 ? 'AM' : 'PM'}` }
const hours = (n: number) => `${Number((n / 60).toFixed(2))} ${n === 60 ? 'hour' : 'hours'}`

type Slot = { c: MatchedClass; day: number; s: number; e: number }
const slots = (cs: MatchedClass[]): Slot[] => cs.flatMap((c) => c.days.map((day) => ({ c, day, s: min(c.start), e: min(c.end) })))

// Pairs of slots that share a key and overlap in time; each clashing pair is reported once.
function clashes(all: Slot[], key: (x: Slot) => string | null): [Slot, Slot][] {
  const groups = new Map<string, Slot[]>()
  for (const x of all) { const k = key(x); if (k) groups.set(`${k}|${x.day}`, [...(groups.get(`${k}|${x.day}`) ?? []), x]) }
  const out: [Slot, Slot][] = []
  for (const g of groups.values()) {
    g.sort((a, b) => a.s - b.s)
    for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length && g[j].s < g[i].e; j++) out.push([g[i], g[j]])
  }
  return out
}

export function checkImport(pages: ExtractedPage[], classes: MatchedClass[], rooms: RoomCap[]): CheckIssue[] {
  const issues: CheckIssue[] = []
  const add = (i: Omit<CheckIssue, 'suggestions' | 'imported_value'> & { suggestions?: string[]; imported_value?: string | null }) =>
    issues.push({ suggestions: [], imported_value: null, ...i })
  const roomById = new Map(rooms.map((r) => [r.id, r]))
  const lessons = classes.filter((c) => c.kind === 'class')

  for (const p of pages) {
    const mine = lessons.filter((c) => c.page === p.page)
    const section = mine[0]?.section ?? p.section ?? `page ${p.page}`
    // Hours per week against units; practicum and subjects with no units are skipped.
    for (const l of p.legend) {
      if (/practicum/i.test(l.title)) continue
      const cs = mine.filter((c) => c.subjectCode === l.code)
      if (!cs.length) { add({ page: p.page, cell_key: `p${p.page}:legend:${l.code}`, field: 'subject', severity: 'red', code: 'legend_not_in_grid', message: `${l.code} ${l.title} is listed but has no class`, extracted_value: l.code }); continue }
      const m = cs.reduce((a, c) => a + c.days.length * (min(c.end) - min(c.start)), 0)
      if (l.units && m !== l.units * 60) add({ page: p.page, cell_key: `p${p.page}:legend:${l.code}`, field: 'time', severity: 'yellow', code: 'hours_units_mismatch', message: `${l.code} meets ${hours(m)} a week for ${l.units} units`, extracted_value: hours(m), imported_value: `${l.units} units` })
    }
    // Two classes of the same section at the same time.
    for (const [a, b] of clashes(slots(mine), () => section)) add({ page: p.page, cell_key: b.c.cellKey, field: 'time', severity: 'red', code: 'section_overlap', message: `${section} has two classes on ${DAY[b.day]} at ${fmt(b.c.start)}`, extracted_value: `${a.c.subjectTitle} / ${b.c.subjectTitle}`, suggestions: [a.c.cellKey] })
    // Class size against the smallest room the section uses.
    if (p.students) {
      const small = mine.map((c) => (c.roomId ? roomById.get(c.roomId) : undefined)).filter((r): r is RoomCap => !!r && r.capacity < p.students!)
      if (small.length) {
        const codes = [...new Set(small.map((r) => r.code))].sort()
        add({ page: p.page, cell_key: `p${p.page}:section`, field: 'capacity', severity: 'red', code: 'over_capacity', message: `${p.students} students; ${codes.join(', ')} ${codes.length === 1 ? 'holds' : 'hold'} ${Math.min(...small.map((r) => r.capacity))}`, extracted_value: String(p.students), suggestions: codes })
      }
    }
  }

  // Across sections: one room or one instructor in two places at once.
  const all = slots(lessons)
  const describe = (x: Slot) => `${x.c.section} ${x.c.subjectTitle ?? x.c.subjectText}`
  for (const [a, b] of clashes(all, (x) => x.c.roomId)) {
    const code = roomById.get(a.c.roomId!)?.code ?? a.c.roomText ?? ''
    add({ page: b.c.page, cell_key: b.c.cellKey, field: 'room', severity: 'red', code: 'room_conflict', message: `${code} is used by ${describe(a)} and ${describe(b)} on ${DAY[b.day]} ${fmt(a.c.start)} and ${fmt(b.c.start)}`, extracted_value: code, suggestions: [a.c.cellKey] })
  }
  for (const [a, b] of clashes(all, (x) => (x.c.instructor ? x.c.instructor.toLowerCase() : null))) {
    add({ page: b.c.page, cell_key: b.c.cellKey, field: 'instructor', severity: 'red', code: 'instructor_conflict', message: `${a.c.instructor} teaches ${describe(a)} and ${describe(b)} at the same time on ${DAY[b.day]}`, extracted_value: a.c.instructor!, suggestions: [a.c.cellKey] })
  }
  return issues
}
