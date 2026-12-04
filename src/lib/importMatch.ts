// Stage 4: cleans what the PDF reader extracted and matches subjects, rooms and instructors. Anything uncertain becomes an issue.
import { matchRoom, type PreviewRow, type RoomRef } from '../../supabase/functions/_shared/schedule.ts'
import type { ExtractedPage, LegendRow } from './pdfGrid'

export type Alias = { kind: 'room' | 'subject' | 'instructor'; alias_norm: string; target: string }
export type Severity = 'red' | 'yellow'
export type IssueCode =
  | 'subject_variant' | 'subject_unmatched' | 'room_unknown' | 'room_ambiguous' | 'room_missing' | 'room_tba'
  | 'instructor_variant' | 'instructor_incomplete' | 'instructor_ambiguous'
export type Issue = {
  page: number; cell_key: string; field: 'subject' | 'room' | 'instructor'; severity: Severity; code: IssueCode
  message: string; extracted_value: string; imported_value: string | null; suggestions: string[]
}
export type MatchedClass = {
  page: number; cellKey: string; section: string; kind: 'class' | 'practicum'
  days: number[]; start: string; end: string
  subjectText: string; subjectCode: string | null; subjectTitle: string | null
  roomText: string | null; roomId: string | null
  instructorText: string | null; instructor: string | null
}
export type FacultyCandidate = { id: string; full_name: string }
export type FacultyMatch = { status: 'matched'; facultyId: string } | { status: 'ambiguous' | 'unmatched' | 'missing'; facultyId: null }
// A saved answer the matcher used, shown in the review so learning is never silent.
export type Learned = { cell_key: string; page: number; kind: Alias['kind']; alias_norm: string; target: string; text: string }
export type ImportResult = { classes: MatchedClass[]; issues: Issue[]; rows: PreviewRow[]; learned: Learned[] }

const DAY_NUM: Record<string, number> = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 }
const STOP = new Set(['and', 'of', 'the', 'in', 'to', 'for', 'incl'])

// Unicode cleanup, one kind of dash, words rejoined after a line-break hyphen ("Human- Computer").
export const cleanText = (s: string) =>
  s.normalize('NFKC').replace(/[‐-―−]/g, '-').replace(/(\w)- (?=[A-Z])/g, '$1-').replace(/\s+/g, ' ').trim()

// Same rule as the database's import_norm(): lowercase, titles and punctuation removed.
export const importNorm = (s: string) =>
  s.toLowerCase().replace(/\b(mr|ms|mrs|dr|engr|prof)\.?\s+/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
/** Subjects that never use a room, such as on-the-job training and thesis. */
export const needsNoRoom = (subject: string) => /(ojt|on[- ]the[- ]job|thesis|practicum|capstone|internship)/i.test(subject)
export const sectionCode = (s: string | null) => (s ? cleanText(s).replace(/\s*-\s*/, '-').replace(/\s+/g, '') : '')

const tokens = (s: string) => importNorm(s).split(' ').filter((t) => t && !STOP.has(t))

// Every word of the shorter name is the start of a word in the longer one ("System Admin" in "Systems Administration and Maintenance").
function prefixScore(a: string, b: string): number {
  const ta = tokens(a), tb = tokens(b)
  if (!ta.length || !tb.length) return 0
  const [s, l] = ta.length <= tb.length ? [ta, tb] : [tb, ta]
  const used = new Set<number>()
  let hit = 0
  for (const t of s) {
    const j = l.findIndex((u, k) => !used.has(k) && (u.startsWith(t) || t.startsWith(u) || (t.length > 3 && u.startsWith(t.slice(0, -1)))))
    if (j >= 0) { used.add(j); hit++ }
  }
  return (hit / s.length) * (0.8 + 0.2 * (hit / l.length))
}

function jaroWinkler(a: string, b: string): number {
  if (a === b) return 1
  const r = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1)
  const ma = new Array(a.length).fill(false), mb = new Array(b.length).fill(false)
  let m = 0
  for (let i = 0; i < a.length; i++) for (let j = Math.max(0, i - r); j < Math.min(b.length, i + r + 1); j++) if (!mb[j] && a[i] === b[j]) { ma[i] = mb[j] = true; m++; break }
  if (!m) return 0
  let t = 0, k = 0
  for (let i = 0; i < a.length; i++) if (ma[i]) { while (!mb[k]) k++; if (a[i] !== b[k]) t++; k++ }
  const jaro = (m / a.length + m / b.length + (m - t / 2) / m) / 3
  let p = 0
  while (p < 4 && a[p] === b[p]) p++
  return jaro + p * 0.1 * (1 - jaro)
}

const SECTION_LABEL = /\s+(BS[A-Z]{1,4})\s*-?\s*\d[A-Z]\s*$/

function matchSubject(text: string, legend: LegendRow[], aliases: Alias[]): { row: LegendRow | null; sure: boolean; ranked?: LegendRow[]; learned?: Alias } {
  const stripped = text.replace(SECTION_LABEL, '').trim()
  const byTitle = (title: string) => legend.find((l) => squash(l.title) === squash(title)) ?? null
  const exact = byTitle(text)
  if (exact) return { row: exact, sure: true }
  const al = aliases.find((a) => a.kind === 'subject' && a.alias_norm === importNorm(text))
  const learned = al ? byTitle(al.target) ?? legend.find((l) => l.code === al.target) ?? null : null
  if (learned) return { row: learned, sure: true, learned: al! }
  const ranked = legend.map((l) => ({ l, s: Math.max(prefixScore(stripped, l.title), jaroWinkler(squash(stripped), squash(l.title))) })).sort((a, b) => b.s - a.s)
  const [best, next] = ranked
  if (best && best.s >= 0.8 && (!next || best.s - next.s >= 0.05)) return { row: best.l, sure: false }
  return { row: null, sure: false, ranked: ranked.slice(0, 3).map((x) => x.l) }
}

// A person is the set of name words without titles and initials; the fullest spelling is the one shown.
const personKey = (s: string) => importNorm(s).split(' ').filter((t) => t.length > 1)

const FACULTY_SUFFIXES = new Set(['jr', 'sr', 'ii', 'iii', 'iv'])
const facultyNameKey = (name: string) => {
  const comma = name.indexOf(',')
  const reordered = comma >= 0 ? `${name.slice(comma + 1)} ${name.slice(0, comma)}` : name
  return importNorm(reordered).split(' ').filter((t) => t.length > 1 && !FACULTY_SUFFIXES.has(t)).sort().join(' ')
}

/** Only a unique full-name match is linked automatically; partial and duplicate names stay unassigned. */
export function matchFaculty(name: string | null | undefined, candidates: FacultyCandidate[]): FacultyMatch {
  if (!name?.trim()) return { status: 'missing', facultyId: null }
  const key = facultyNameKey(name)
  if (!key || key.split(' ').length < 2) return { status: 'unmatched', facultyId: null }
  const found = candidates.filter((p) => facultyNameKey(p.full_name) === key)
  return found.length === 1 ? { status: 'matched', facultyId: found[0].id }
    : found.length > 1 ? { status: 'ambiguous', facultyId: null }
      : { status: 'unmatched', facultyId: null }
}

function people(pages: ExtractedPage[], aliases: Alias[]) {
  const names = new Map<string, string>()
  const add = (n: string) => { const k = personKey(n).join(' '); if (!k) return; const cur = names.get(k); if (!cur || n.length > cur.length) names.set(k, n) }
  for (const p of pages) for (const l of p.legend) if (l.instructor) add(cleanText(l.instructor))
  for (const a of aliases) if (a.kind === 'instructor') add(a.target)
  return [...names].map(([k, display]) => ({ words: k.split(' '), display }))
}

function matchInstructor(name: string, all: { words: string[]; display: string }[], aliases: Alias[]) {
  const al = aliases.find((a) => a.kind === 'instructor' && a.alias_norm === importNorm(name))
  if (al) return { person: al.target, learned: al }
  const w = personKey(name)
  const same = all.find((p) => p.words.join(' ') === w.join(' '))
  const within = all.filter((p) => p.words.length > w.length && w.every((t) => p.words.includes(t)))
  if (w.length <= 1) return { person: same?.display ?? null, code: 'instructor_incomplete' as const, severity: 'yellow' as const, suggestions: within.map((p) => p.display), message: `"${name}" has no first name` }
  if (within.length === 1) return { person: within[0].display, code: 'instructor_variant' as const, severity: 'yellow' as const, suggestions: [within[0].display], message: `"${name}" is probably ${within[0].display}` }
  if (within.length > 1) return { person: null, code: 'instructor_ambiguous' as const, severity: 'red' as const, suggestions: within.map((p) => p.display), message: `"${name}" could be ${within.map((p) => p.display).join(' or ')}` }
  // Words split across two different people ("Juna May Gatchalian").
  const parts = all.filter((p) => p.words.join(' ') !== w.join(' ') && p.words.some((t) => w.includes(t)))
  if (parts.length >= 2 && w.every((t) => parts.some((p) => p.words.includes(t)))) {
    const top = parts.sort((a, b) => w.filter((t) => b.words.includes(t)).length - w.filter((t) => a.words.includes(t)).length).slice(0, 2)
    return { person: null, code: 'instructor_ambiguous' as const, severity: 'red' as const, suggestions: top.map((p) => p.display), message: `"${name}" mixes ${top.map((p) => p.display).join(' and ')}` }
  }
  return { person: same?.display ?? name }
}

export function buildImport(pages: ExtractedPage[], rooms: RoomRef[], aliases: Alias[] = []): ImportResult {
  const classes: MatchedClass[] = [], issues: Issue[] = [], rows: PreviewRow[] = [], learned: Learned[] = []
  const everyone = people(pages, aliases)
  const flag = (i: Omit<Issue, 'suggestions'> & { suggestions?: string[] }) => issues.push({ suggestions: [], ...i })

  for (const p of pages) {
    const section = sectionCode(p.section)
    const legend = p.legend.map((l) => ({ ...l, title: cleanText(l.title), instructor: l.instructor ? cleanText(l.instructor) : null }))
    const instructorOf = new Map<string, string | null>()
    for (const l of legend) {
      if (!l.instructor) { instructorOf.set(l.code, null); continue }
      const m = matchInstructor(l.instructor, everyone, aliases)
      instructorOf.set(l.code, m.person)
      if ('learned' in m && m.learned) learned.push({ cell_key: `p${p.page}:legend:${l.code}`, page: p.page, kind: 'instructor', alias_norm: m.learned.alias_norm, target: m.learned.target, text: l.instructor })
      if (m.code) flag({ page: p.page, cell_key: `p${p.page}:legend:${l.code}`, field: 'instructor', severity: m.severity, code: m.code, message: m.message, extracted_value: l.instructor, imported_value: m.person, suggestions: m.suggestions })
    }
    for (const c of p.classes) {
      const text = cleanText(c.subjectText)
      const practicum = !c.roomText && /\b(on the job|practicum|ojt)\b/i.test(c.text)
      const subj = practicum
        ? { row: legend.find((l) => /practicum/i.test(l.title)) ?? null, sure: true, ranked: [] as LegendRow[] }
        : matchSubject(text, legend, aliases)
      if ('learned' in subj && subj.learned) learned.push({ cell_key: c.cellKey, page: p.page, kind: 'subject', alias_norm: subj.learned.alias_norm, target: subj.learned.target, text })
      if (!subj.row) flag({ page: p.page, cell_key: c.cellKey, field: 'subject', severity: 'red', code: 'subject_unmatched', message: `"${text}" is not in this page's subject list`, extracted_value: text, imported_value: null, suggestions: (subj.ranked ?? []).map((l) => `${l.code} ${l.title}`) })
      else if (!subj.sure) flag({ page: p.page, cell_key: c.cellKey, field: 'subject', severity: 'yellow', code: 'subject_variant', message: `"${text}" matched to ${subj.row.code} ${subj.row.title}`, extracted_value: text, imported_value: subj.row.code, suggestions: [`${subj.row.code} ${subj.row.title}`] })

      let roomId: string | null = null
      const rt = c.roomText ? cleanText(c.roomText) : null
      if (!practicum) {
        if (!rt) flag({ page: p.page, cell_key: c.cellKey, field: 'room', severity: 'red', code: 'room_missing', message: 'No room is printed for this class', extracted_value: '', imported_value: null })
        else if (/^tba$/i.test(rt)) flag({ page: p.page, cell_key: c.cellKey, field: 'room', severity: 'yellow', code: 'room_tba', message: 'Room is TBA', extracted_value: rt, imported_value: null })
        else {
          const al = aliases.find((a) => a.kind === 'room' && a.alias_norm === importNorm(rt))
          const m = al ? { status: 'matched' as const, id: al.target } : matchRoom(rt, rooms)
          if (m.status === 'matched') { roomId = m.id; if (al) learned.push({ cell_key: c.cellKey, page: p.page, kind: 'room', alias_norm: al.alias_norm, target: al.target, text: rt }) }
          else if (m.status === 'ambiguous') flag({ page: p.page, cell_key: c.cellKey, field: 'room', severity: 'red', code: 'room_ambiguous', message: `Room "${rt}" matches more than one room`, extracted_value: rt, imported_value: null, suggestions: m.ids.map((id) => rooms.find((r) => r.id === id)?.code ?? id) })
          else flag({ page: p.page, cell_key: c.cellKey, field: 'room', severity: 'red', code: 'room_unknown', message: `Room "${rt}" is not in the room list`, extracted_value: rt, imported_value: null })
        }
      }
      const mc: MatchedClass = {
        page: p.page, cellKey: c.cellKey, section, kind: practicum ? 'practicum' : 'class', days: c.days.map((d) => DAY_NUM[d]), start: c.start, end: c.end,
        subjectText: practicum ? cleanText(c.text) : text, subjectCode: subj.row?.code ?? null, subjectTitle: subj.row?.title ?? null,
        roomText: rt, roomId, instructorText: subj.row ? legend.find((l) => l.code === subj.row!.code)?.instructor ?? null : null,
        instructor: subj.row ? instructorOf.get(subj.row.code) ?? null : null,
      }
      classes.push(mc)
      const mine = issues.filter((i) => i.cell_key === c.cellKey || i.cell_key === `p${p.page}:legend:${subj.row?.code}`)
      for (const day of mc.days) rows.push({
        subject: (mc.subjectTitle ?? mc.subjectText).slice(0, 120), day, start: c.start, end: c.end, room_id: roomId, room_text: rt ?? '', section,
        ...(practicum && { no_room: true }), confidence: mine.some((i) => i.severity === 'red') ? 'low' : mine.length ? 'medium' : 'high', problems: mine.map((i) => i.message),
      })
    }
  }
  return { classes, issues, rows, learned }
}
