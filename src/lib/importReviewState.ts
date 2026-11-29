// Stage 9: what happens when the head answers a flagged cell. Pure functions so the rules are tested without a browser.
import type { Issue, MatchedClass } from './importMatch'
import type { CheckIssue } from './importCheck'
import type { ExtractedPage } from './pdfGrid'
import { checkImport, type RoomCap } from './importCheck.ts'

export type AnyIssue = Issue | CheckIssue
export type Choice = { type: 'suggestion'; value: string } | { type: 'room'; roomId: string } | { type: 'keep' }
export type Answer = {
  key: string; cell_key: string; field: string; code: string; status: 'resolved' | 'dismissed'; label: string
  resolution: Record<string, unknown>; alias?: { kind: 'room' | 'subject' | 'instructor'; alias: string; target: string }
  at?: string  // when the head answered, for the change log
}

export const issueKey = (i: { cell_key: string; field: string; code: string }) => `${i.cell_key}|${i.field}|${i.code}`
const legendCode = (cellKey: string) => (cellKey.includes(':legend:') ? cellKey.split(':legend:')[1] : null)

// Which kinds of question a suggested name or subject can answer.
export const SUGGESTABLE = new Set(['subject_variant', 'subject_unmatched', 'instructor_variant', 'instructor_incomplete', 'instructor_ambiguous'])
// Which kinds of problem a room picker can fix.
export const ROOM_CODES = new Set(['room_unknown', 'room_ambiguous', 'room_missing', 'room_tba', 'room_conflict', 'over_capacity'])

export function applyAnswer(classes: MatchedClass[], issue: AnyIssue, choice: Choice, rooms: RoomCap[]): { classes: MatchedClass[]; answer: Answer } {
  const base = { key: issueKey(issue), cell_key: issue.cell_key, field: issue.field, code: issue.code }
  if (choice.type === 'keep') return { classes, answer: { ...base, status: 'dismissed', label: 'Kept as printed', resolution: { kept: issue.extracted_value } } }
  const page = Number(issue.cell_key.slice(1).split(':')[0])
  if (choice.type === 'room') {
    const room = rooms.find((r) => r.id === choice.roomId)
    if (!room) throw new Error('Choose a room from the list')
    // A capacity problem covers the whole section, so the new room replaces the small one in every class of it.
    const small = issue.code === 'over_capacity' ? new Set(issue.suggestions) : null
    const next = classes.map((c) => {
      if (small) return c.page === page && c.roomId && small.has(rooms.find((r) => r.id === c.roomId)?.code ?? '') ? { ...c, roomId: room.id } : c
      return c.cellKey === issue.cell_key ? { ...c, roomId: room.id } : c
    })
    const learn = ['room_unknown', 'room_ambiguous'].includes(issue.code) && issue.extracted_value
    return { classes: next, answer: { ...base, status: 'resolved', label: room.code, resolution: { room: room.code }, ...(learn ? { alias: { kind: 'room' as const, alias: issue.extracted_value, target: room.id } } : {}) } }
  }
  // Only name and subject questions take a suggestion (a clash, for example, cannot be answered with a name).
  if (!SUGGESTABLE.has(issue.code) || !choice.value.trim()) throw new Error('That answer does not fit this question')
  if (issue.field === 'subject') {
    const [code, ...rest] = choice.value.split(' '), title = rest.join(' ')
    const next = classes.map((c) => (c.cellKey === issue.cell_key ? { ...c, subjectCode: code, subjectTitle: title } : c))
    return { classes: next, answer: { ...base, status: 'resolved', label: `${code} ${title}`, resolution: { subject: code }, alias: { kind: 'subject', alias: issue.extracted_value, target: title } } }
  }
  if (issue.field === 'instructor') {
    const code = legendCode(issue.cell_key)
    const next = classes.map((c) => (c.page === page && c.subjectCode === code ? { ...c, instructor: choice.value } : c))
    return { classes: next, answer: { ...base, status: 'resolved', label: choice.value, resolution: { instructor: choice.value }, alias: { kind: 'instructor', alias: issue.extracted_value, target: choice.value } } }
  }
  throw new Error('This problem has no suggested answer; keep it as printed or change the room')
}

// Matching issues stay until answered; checks are re-run on the current classes, so a fixed clash disappears by itself.
export function reviewIssues(pages: ExtractedPage[], classes: MatchedClass[], matchIssues: Issue[], answers: Map<string, Answer>, rooms: RoomCap[]) {
  const all: AnyIssue[] = [...matchIssues, ...checkImport(pages, classes, rooms)]
  const open = all.filter((i) => !answers.has(issueKey(i)))
  return { all, open, red: open.filter((i) => i.severity === 'red').length, yellow: open.filter((i) => i.severity === 'yellow').length }
}
