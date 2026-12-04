// Schedule text helpers shared by the browser (CSV/Excel import) and the Edge Function (AI-read PDFs/photos).
// Pure TypeScript: no Deno, Node or DOM globals, no zod, so it is safe to bundle into the client.

export interface RoomRef { id: string; name: string; code: string; short_code: string }

export interface PreviewRow {
  subject: string
  course_code?: string
  units?: number | null
  day: number | null          // 0 = Sunday ... 6 = Saturday
  start: string               // 'HH:MM' or '' when unreadable
  end: string
  room_id: string | null
  room_text: string
  no_room?: boolean           // on-the-job training or thesis: saved in the timetable, no room held
  section: string
  program?: string
  year?: string
  adviser?: string
  student_count?: number | null
  instructor?: string | null
  faculty_id?: string | null
  faculty_match?: 'matched' | 'ambiguous' | 'unmatched' | 'missing'
  confidence: 'high' | 'medium' | 'low'
  problems: string[]          // hints from reading the file; the database re-validates everything
}

const DAY_WORDS: Record<string, number> = {
  sun: 0, sunday: 0, linggo: 0,
  mon: 1, monday: 1, lunes: 1,
  tue: 2, tues: 2, tuesday: 2, martes: 2,
  wed: 3, weds: 3, wednesday: 3, miyerkules: 3,
  thu: 4, thur: 4, thurs: 4, thursday: 4, huwebes: 4,
  fri: 5, friday: 5, biyernes: 5,
  sat: 6, saturday: 6, sabado: 6,
}

/** One compact code string such as "MWF", "TTh" or "TThS". T=Tue, Th=Thu, S=Sat, Su=Sun. */
function parseCodes(s: string): number[] | null {
  const out: number[] = []
  let i = 0
  while (i < s.length) {
    if (s.startsWith('th', i)) { out.push(4); i += 2 }
    else if (s.startsWith('su', i)) { out.push(0); i += 2 }
    else {
      const c = s[i]
      const d = c === 'm' ? 1 : c === 't' ? 2 : c === 'w' ? 3 : c === 'f' ? 5 : c === 's' ? 6 : -1
      if (d < 0) return null
      out.push(d); i += 1
    }
  }
  return out.length ? out : null
}

/** "Mon", "Monday", "Lunes", "MWF", "TTh", "Mon/Wed", "Mon-Fri" -> sorted unique day numbers, or null if unreadable. */
export function parseDays(input: string): number[] | null {
  const s = (input ?? '').trim().toLowerCase().replace(/\./g, '')
  if (!s) return null
  const days = new Set<number>()
  for (const tok of s.split(/[\s,;/&+]+/).filter(Boolean)) {
    if (tok in DAY_WORDS) { days.add(DAY_WORDS[tok]); continue }
    const range = tok.match(/^([a-z]+)-([a-z]+)$/)
    if (range && range[1] in DAY_WORDS && range[2] in DAY_WORDS) {
      let a = DAY_WORDS[range[1]]; const b = DAY_WORDS[range[2]]
      for (let n = 0; n < 7; n++) { days.add(a); if (a === b) break; a = (a + 1) % 7 }
      continue
    }
    if (/^[a-z]+$/.test(tok)) {
      const codes = parseCodes(tok)
      if (codes) { codes.forEach((d) => days.add(d)); continue }
    }
    return null
  }
  return days.size ? [...days].sort((a, b) => a - b) : null
}

const pad = (n: number) => String(n).padStart(2, '0')

/** "9:00", "09:00", "9am", "9:30 PM", "1330", "13:30:00", "noon" -> 'HH:MM', or null. */
export function normalizeTime(input: string): string | null {
  const t = (input ?? '').trim().toLowerCase().replace(/\./g, '')
  if (!t) return null
  if (t === 'noon' || t === 'tanghali') return '12:00'
  const m = t.match(/^(\d{1,2}):?(\d{2})?(?::\d{2})?\s*(am|pm|a|p)?$/)
  if (!m) return null
  let h = Number(m[1])
  const min = m[2] ? Number(m[2]) : 0
  const ap = m[3]
  if (min > 59) return null
  if (ap) {
    if (h < 1 || h > 12) return null
    const pm = ap.startsWith('p')
    h = pm ? (h === 12 ? 12 : h + 12) : (h === 12 ? 0 : h)
  } else if (h > 23) return null
  return `${pad(h)}:${pad(min)}`
}

/** "9:00-10:30", "9:00 AM - 10:30 AM", "0900 to 1030" -> ['09:00','10:30'] */
export function splitTimeRange(input: string): [string, string] | null {
  const parts = (input ?? '').split(/\s*(?:-|–|—|to|hanggang)\s*/i)
  if (parts.length !== 2) return null
  const a = normalizeTime(parts[0]), b = normalizeTime(parts[1])
  return a && b ? [a, b] : null
}

const squash = (s: string) =>
  (s ?? '').toLowerCase().replace(/\b(room|rm|silid)\b/g, ' ').replace(/[^a-z0-9]+/g, '')

export type RoomMatch = { status: 'matched'; id: string } | { status: 'ambiguous'; ids: string[] } | { status: 'none' }

/** Map free text ("Rm 204", "CS Lab 1") to a room. Anything not clearly one room is left for the head to choose. */
export function matchRoom(text: string, rooms: RoomRef[]): RoomMatch {
  const q = squash(text)
  if (q.length < 1) return { status: 'none' }
  const keys = (r: RoomRef) => [squash(r.name), squash(r.code), squash(r.short_code)].filter(Boolean)
  const exact = rooms.filter((r) => keys(r).includes(q))
  if (exact.length === 1) return { status: 'matched', id: exact[0].id }
  if (exact.length > 1) return { status: 'ambiguous', ids: exact.map((r) => r.id) }
  if (q.length < 2) return { status: 'none' }
  const loose = rooms.filter((r) => keys(r).some((k) => k.length >= 2 && (k.includes(q) || q.includes(k))))
  if (loose.length === 1) return { status: 'matched', id: loose[0].id }
  if (loose.length > 1) return { status: 'ambiguous', ids: loose.map((r) => r.id) }
  return { status: 'none' }
}

/** Minimal RFC-4180 CSV reader (quotes, escaped quotes, CRLF, BOM). The delimiter is detected from the header line. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '')
  const first = src.split(/\r?\n/, 1)[0] ?? ''
  const delim = [',', ';', '\t'].map((d) => ({ d, n: first.split(d).length })).sort((a, b) => b.n - a.n)[0].d
  const rows: string[][] = []
  let row: string[] = [], cell = '', inQ = false
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (inQ) {
      if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++ } else inQ = false }
      else cell += c
    } else if (c === '"') inQ = true
    else if (c === delim) { row.push(cell.trim()); cell = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++
      row.push(cell.trim()); cell = ''
      if (row.some((x) => x !== '')) rows.push(row)
      row = []
    } else cell += c
  }
  row.push(cell.trim())
  if (row.some((x) => x !== '')) rows.push(row)
  return rows
}

const HEADERS: Record<string, string[]> = {
  subject: ['subject', 'course', 'class', 'title', 'description', 'name', 'coursetitle'],
  course_code: ['coursecode', 'subjectcode', 'subjcode'],
  units: ['units', 'unit', 'credits'],
  day: ['day', 'days'],
  start: ['start', 'starttime', 'from', 'timestart', 'timein'],
  end: ['end', 'endtime', 'to', 'until', 'timeend', 'timeout'],
  time: ['time', 'schedule', 'hours'],
  room: ['room', 'venue', 'location', 'classroom', 'rm'],
  instructor: ['instructor', 'faculty', 'lecturer', 'teacher', 'instructorname', 'facultyname'],
  section: ['section', 'sec', 'block'],
}
const headerKey = (h: string) => {
  const k = (h ?? '').toLowerCase().replace(/[^a-z]+/g, '')
  return Object.keys(HEADERS).find((f) => HEADERS[f].includes(k))
}

export const CSV_TEMPLATE = 'subject,day,start,end,room,section,instructor\nCS 101 - Intro to Computing,MWF,09:00,10:00,Room 204,A,Jane Cruz\nCS 102 - Programming 1,TTh,13:00,14:30,CS Lab 1,B,Jane Cruz\n'

/** Turn a table of cells (CSV or spreadsheet) into preview rows. A header row is optional; "MWF"-style days expand to one row each. */
export function rowsFromTable(table: string[][], rooms: RoomRef[]): { rows: PreviewRow[]; skipped: number } {
  if (!table.length) return { rows: [], skipped: 0 }
  const map: Record<string, number> = {}
  const recognised = table[0].map(headerKey)
  const hasHeader = recognised.filter(Boolean).length >= 2
  if (hasHeader) recognised.forEach((f, i) => { if (f && !(f in map)) map[f] = i })
  else ['subject', 'day', 'start', 'end', 'room', 'section', 'instructor'].forEach((f, i) => { map[f] = i })
  const body = hasHeader ? table.slice(1) : table
  const get = (r: string[], f: string) => (f in map ? (r[map[f]] ?? '').trim() : '')

  const rows: PreviewRow[] = []
  let skipped = 0
  for (const r of body) {
    if (!r.some((c) => (c ?? '').trim())) { skipped++; continue }
    const problems: string[] = []
    const subject = get(r, 'subject')
    if (!subject) problems.push('Subject is missing')

    let start = normalizeTime(get(r, 'start')) ?? '', end = normalizeTime(get(r, 'end')) ?? ''
    if ((!start || !end) && get(r, 'time')) {
      const sr = splitTimeRange(get(r, 'time'))
      if (sr) { start = sr[0]; end = sr[1] }
    }
    if (!start || !end) problems.push('Could not read the start/end time')

    const roomText = get(r, 'room')
    const m = roomText ? matchRoom(roomText, rooms) : { status: 'none' as const }
    const roomId = m.status === 'matched' ? m.id : null
    if (!roomId) problems.push(m.status === 'ambiguous' ? `"${roomText}" matches several rooms - choose one` : roomText ? `Room "${roomText}" was not found - choose one` : 'Room is missing')

    const dayText = get(r, 'day')
    const days = dayText ? parseDays(dayText) : null
    if (!days) {
      problems.push(dayText ? `Could not read the day "${dayText}"` : 'Day is missing')
      rows.push({ subject, course_code: get(r, 'course_code'), units: Number(get(r, 'units')) || null, day: null, start, end, room_id: roomId, room_text: roomText, section: get(r, 'section'), instructor: get(r, 'instructor') || null, confidence: 'high', problems })
    } else {
      for (const d of days) rows.push({ subject, course_code: get(r, 'course_code'), units: Number(get(r, 'units')) || null, day: d, start, end, room_id: roomId, room_text: roomText, section: get(r, 'section'), instructor: get(r, 'instructor') || null, confidence: 'high', problems: [...problems] })
    }
  }
  return { rows, skipped }
}

const hhmm = (totalMinutes: number) => { const m = Math.round(totalMinutes) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}` }

/** A spreadsheet cell -> text. Excel stores times as a fraction of a day (0.604166 = 14:30) or as a Date on 1899-12-30. */
export function cellToString(v: unknown): string {
  if (v == null || typeof v === 'boolean') return ''
  if (typeof v === 'string') return v.trim()
  if (typeof v === 'number') return v >= 0 && v < 1 ? hhmm(v * 1440) : String(v)
  if (v instanceof Date) {
    const t = v.getTime()
    if (Number.isNaN(t)) return ''
    // time-only cells come back on Excel's epoch (1899/1900); read them in UTC, which is how the reader encodes them
    return v.getUTCFullYear() < 1901 ? hhmm(v.getUTCHours() * 60 + v.getUTCMinutes()) : v.toISOString().slice(0, 10)
  }
  return String(v).trim()
}

export const cellsToTable = (rows: unknown[][]): string[][] => rows.map((r) => r.map(cellToString))
