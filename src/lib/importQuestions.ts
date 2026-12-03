// Stage 10: turns each flagged cell into one plain question with its answer buttons. Fixed templates filled with facts;
// no AI is involved, so wording is instant, the same every time, and no names leave the system.
import type { ExtractedPage } from './pdfGrid'
import type { MatchedClass } from './importMatch'
import type { AnyIssue } from './importReviewState'
import { where } from './importReport.ts'

export type Part = { t: string; b?: boolean }
export type Action = { kind: 'suggestion'; label: string; value: string } | { kind: 'room'; label: string } | { kind: 'keep'; label: string }
/** `movable`: the classes that share a clash, so the head chooses which one moves. */
export type Question = { parts: Part[]; actions: Action[]; movable?: { cellKey: string; label: string }[] }

const b = (t: string): Part => ({ t, b: true })
const p = (t: string): Part => ({ t })
const clock = (t: string) => `${Number(t.slice(0, 2)) % 12 || 12}:${t.slice(3)}`
const sec = (s: string | null) => (s ?? '').replace(/\s*[–-]\s*/, '-')

/** The two classes in a clash, each named by section, subject and time. */
function movables(a: MatchedClass | undefined, b: MatchedClass | undefined): Question['movable'] {
  const name = (c: MatchedClass) => ({ cellKey: c.cellKey, label: `${sec(c.section)} ${c.subjectTitle ?? c.subjectText}, ${clock(c.start)}–${clock(c.end)}` })
  return a && b ? [name(a), name(b)] : undefined
}

export function questionFor(issue: AnyIssue, page: ExtractedPage, classes: MatchedClass[], roomCode: (id: string) => string | undefined): Question {
  const section = sec(page.section) || `Page ${page.page}`
  const c = classes.find((x) => x.cellKey === issue.cell_key)
  const subject = c ? c.subjectTitle ?? c.subjectText : ''
  const when = where(page, issue.cell_key).replace(/^Subject table · /, '')
  const lead: Part[] = c ? [b(section), p(`, ${when}, `), b(subject), p(': ')] : [b(section), p(': ')]
  const keep: Action = { kind: 'keep', label: 'Keep as printed' }
  const code = issue.cell_key.includes(':legend:') ? issue.cell_key.split(':legend:')[1] : null
  const legend = code ? page.legend.find((l) => l.code === code) : undefined
  const subj = legend ? `${legend.code} ${legend.title}` : code ?? ''
  const v = issue.extracted_value
  const suggest = (s: string, label = s): Action => ({ kind: 'suggestion', label, value: s })

  switch (issue.code) {
    case 'subject_variant':
      return { parts: [...lead.slice(0, 2), p('the PDF says '), b(`"${v}"`), p('. Is this '), b(issue.suggestions[0] ?? ''), p('?')], actions: [suggest(issue.suggestions[0], `Yes, ${issue.suggestions[0]?.split(' ')[0]}`), keep] }
    case 'subject_unmatched':
      return { parts: [b(section), p(`, ${when}: `), b(`"${v}"`), p(' is not in this section\'s subject list. Which subject is it?')], actions: [...issue.suggestions.map((s) => suggest(s)), keep] }
    case 'room_unknown':
      return { parts: [...lead, p('room '), b(`"${v}"`), p(' is not in the room list. Which room is it?')], actions: [{ kind: 'room', label: 'Choose a room' }, keep] }
    case 'room_ambiguous':
      return { parts: [...lead, p('room '), b(`"${v}"`), p(' could be '), b(issue.suggestions.join(' or ')), p('. Which one?')], actions: [{ kind: 'room', label: 'Choose a room' }, keep] }
    case 'room_missing':
      return { parts: [...lead, p('no room is printed. Which room is it in?')], actions: [{ kind: 'room', label: 'Choose a room' }, keep] }
    case 'room_tba':
      return { parts: [...lead, p('the room is '), b('TBA'), p('. Choose one now, or keep it as TBA (not booked)?')], actions: [{ kind: 'room', label: 'Choose a room' }, { kind: 'keep', label: 'Keep as TBA' }] }
    case 'room_conflict': {
      const other = classes.find((x) => x.cellKey === issue.suggestions[0])
      const room = c?.roomId ? roomCode(c.roomId) ?? v : v
      const them = other ? [b(`${other.section} ${other.subjectTitle ?? other.subjectText}`), p(` also uses it, ${clock(other.start)}–${clock(other.end)}`)] : [p('another section also uses it')]
      return { parts: [...lead, p('it is in '), b(room), p(', but '), ...them, p('. Move one of them to another room, or keep it?')], actions: [{ kind: 'room', label: 'Move to a room' }, keep], movable: movables(c, other) }
    }
    case 'instructor_conflict': {
      const other = classes.find((x) => x.cellKey === issue.suggestions[0])
      const them = other ? [b(`${other.section} ${other.subjectTitle ?? other.subjectText}`), p(`, ${clock(other.start)}–${clock(other.end)}`)] : [p('another class')]
      return { parts: [...lead, b(v), p(' also teaches '), ...them, p(', at the same time. Times can only be changed in the source schedule; keep it as printed for now?')], actions: [{ kind: 'keep', label: 'Keep as printed' }] }
    }
    case 'instructor_variant':
      return { parts: [b(section), p(`, ${subj}: is `), b(`"${v}"`), p(' the same person as '), b(issue.suggestions[0] ?? ''), p('?')], actions: [suggest(issue.suggestions[0], 'Yes, same person'), keep] }
    case 'instructor_incomplete':
      return { parts: [b(section), p(`, ${subj}: `), b(`"${v}"`), p(' has no first name. '), p(issue.suggestions.length ? 'Who is it?' : 'Keep it as printed for now?')], actions: [...issue.suggestions.map((s) => suggest(s)), keep] }
    case 'instructor_ambiguous':
      return { parts: [b(section), p(': '), b(`"${v}"`), p(' mixes two names. Who teaches '), b(subj), p('?')], actions: [...issue.suggestions.map((s) => suggest(s)), keep] }
    case 'hours_units_mismatch':
      return { parts: [b(section), p(': '), b(subj), p(' meets '), b(`${v} a week`), p(', but it is '), b(issue.imported_value ?? ''), p('. Is that how it is taught?')], actions: [{ kind: 'keep', label: 'Yes, keep it' }] }
    case 'legend_not_in_grid':
      return { parts: [b(section), p(': '), b(subj), p(' is listed but has no class in the timetable, so nothing will be booked for it. Keep it that way?')], actions: [{ kind: 'keep', label: 'Yes, keep it' }] }
    case 'section_overlap':
      return { parts: [...lead, p('this section already has '), b(v), p(' at the same time. Move one to another room, or keep it?')], actions: [{ kind: 'room', label: 'Move to a room' }, keep], movable: movables(c, classes.find((x) => x.cellKey === issue.suggestions[0])) }
    case 'over_capacity':
      return { parts: [b(section), p(' has '), b(`${v} students`), p(', but '), b(issue.suggestions.join(', ')), p(issue.suggestions.length === 1 ? ' holds ' : ' hold '), b(issue.message.split(' ').pop() ?? ''), p('. Pick a bigger room for those classes, or keep it?')], actions: [{ kind: 'room', label: 'Pick a bigger room' }, keep] }
    default:
      return { parts: [b(section), p(': '), p((issue as AnyIssue).message)], actions: [keep] }
  }
}

const legendFor = (issue: AnyIssue, page: ExtractedPage) => {
  const code = issue.cell_key.includes(':legend:') ? issue.cell_key.split(':legend:')[1] : null
  const l = code ? page.legend.find((x) => x.code === code) : undefined
  return l ? `${l.code} ${l.title}` : code ?? ''
}

/** Where one flagged cell is, as one short line: section, day and time, subject. */
export function placeOf(issue: AnyIssue, page: ExtractedPage, classes: MatchedClass[]): string {
  const section = sec(page.section) || `Page ${page.page}`
  const c = classes.find((x) => x.cellKey === issue.cell_key)
  if (!c) return `${section} · ${legendFor(issue, page)}`
  return `${section} · ${where(page, issue.cell_key).replace(/^Subject table · /, '')} · ${c.subjectTitle ?? c.subjectText}`
}

/** One question for several identical cells, or null when the single-cell wording is the right one. */
export function groupQuestion(lead: AnyIssue, page: ExtractedPage): Part[] | null {
  const v = lead.extracted_value, s = lead.suggestions
  switch (lead.code) {
    case 'room_unknown': return [p('Which room is '), b(`"${v}"`), p('? It is not in the room list.')]
    case 'room_ambiguous': return [b(`"${v}"`), p(' could be '), b(s.join(' or ')), p('. Which one?')]
    case 'subject_variant': return [p('The PDF says '), b(`"${v}"`), p('. Is this '), b(s[0] ?? ''), p('?')]
    case 'subject_unmatched': return [b(`"${v}"`), p(' is not in the subject list. Which subject is it?')]
    case 'instructor_variant': return [p('Is '), b(`"${v}"`), p(' the same person as '), b(s[0] ?? ''), p('?')]
    case 'instructor_incomplete': return [b(`"${v}"`), p(' has no first name. '), p(s.length ? 'Who is it?' : 'Keep it as printed for now?')]
    case 'instructor_ambiguous': return [b(`"${v}"`), p(' mixes two names. Who is it?')]
    case 'hours_units_mismatch': return [b(legendFor(lead, page)), p(' meets '), b(`${v} a week`), p(', but it is '), b(lead.imported_value ?? ''), p('. Is that how it is taught?')]
    case 'legend_not_in_grid': return [b(legendFor(lead, page)), p(' is listed but has no class in the timetable, so nothing will be booked for it. Keep it that way?')]
    default: return null
  }
}
