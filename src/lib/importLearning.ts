// Stage 12: what RoomWise remembers between imports and how it is reused. Only answers that describe the school are
// learned (names, room words, how many hours a subject meets); clashes and capacity are specific to one schedule and never are.
import type { Alias, Issue } from './importMatch'
import type { RoomCap } from './importCheck'
import { importNorm } from './importMatch.ts'
import { issueKey, type Answer, type AnyIssue } from './importReviewState.ts'

export type SavedAlias = Alias & { id: string; alias: string; created_at: string }
export type SavedRule = { id: string; rule_text: string; rule: Record<string, unknown>; active: boolean; created_at: string }
export type NewRule = { text: string; rule: Record<string, unknown> }

const day = (iso: string) => new Date(iso).toLocaleDateString('en-PH', { day: 'numeric', month: 'short', timeZone: 'Asia/Manila' })
const codeOf = (cellKey: string) => (cellKey.includes(':legend:') ? cellKey.split(':legend:')[1] : null)

// Room rules ("Complab always means GA-310") become room aliases before matching.
export function aliasesFromRules(rules: SavedRule[], rooms: RoomCap[]): Alias[] {
  return rules.flatMap((r) => {
    if (!r.active || r.rule.kind !== 'room_alias' || typeof r.rule.from !== 'string') return []
    const room = rooms.find((x) => x.code === r.rule.to)
    return room ? [{ kind: 'room' as const, alias_norm: importNorm(r.rule.from), target: room.id }] : []
  })
}

// Saved "keep as printed" answers about a subject's hours or a subject with no class close the same question next time.
export function autoAnswers(issues: AnyIssue[], rules: SavedRule[]): Answer[] {
  const out: Answer[] = []
  for (const i of issues) {
    const code = codeOf(i.cell_key)
    const r = rules.find((x) => x.active && x.rule.subject === code &&
      ((x.rule.kind === 'accept_hours' && i.code === 'hours_units_mismatch' && x.rule.hours === i.extracted_value) ||
       (x.rule.kind === 'accept_unscheduled' && i.code === 'legend_not_in_grid')))
    if (r) out.push({ key: issueKey(i), cell_key: i.cell_key, field: i.field, code: i.code, status: 'dismissed', label: `Saved answer from ${day(r.created_at)}`, resolution: { learned: r.id } })
  }
  return out
}

// "Keep as printed" on hours or an unscheduled subject becomes a rule for next time (once per subject and hours).
export function rulesFromAnswers(answers: Answer[], issues: AnyIssue[], existing: SavedRule[]): NewRule[] {
  const out = new Map<string, NewRule>()
  for (const a of answers) {
    if (a.status !== 'dismissed' || a.resolution.learned) continue
    const i = issues.find((x) => issueKey(x) === a.key), code = i && codeOf(i.cell_key)
    if (!i || !code) continue
    const rule = i.code === 'hours_units_mismatch' ? { kind: 'accept_hours', subject: code, hours: i.extracted_value }
      : i.code === 'legend_not_in_grid' ? { kind: 'accept_unscheduled', subject: code } : null
    if (!rule) continue
    const key = JSON.stringify(rule)
    if (existing.some((r) => r.active && JSON.stringify({ ...r.rule }) === key)) continue
    out.set(key, { text: rule.kind === 'accept_hours' ? `${code} meeting ${rule.hours} a week is correct` : `${code} has no class in the timetable`, rule })
  }
  return [...out.values()]
}

// "Used your saved answer from 27 Nov" lines for the review, one per question RoomWise did not need to ask.
export function learnedNotes(learned: { cell_key: string; kind: string; alias_norm: string; text: string; target: string }[], saved: SavedAlias[], roomCode: (id: string) => string | undefined) {
  return learned.map((l) => {
    const s = saved.find((x) => x.kind === l.kind && x.alias_norm === l.alias_norm)
    const to = l.kind === 'room' ? roomCode(l.target) ?? l.target : l.target
    return { cell_key: l.cell_key, text: `"${l.text}" → ${to}`, when: s ? `Saved answer from ${day(s.created_at)}` : 'Saved rule' }
  })
}

export const isMatchIssue = (i: AnyIssue): i is Issue => ['subject_', 'room_', 'instructor_'].some((p) => i.code.startsWith(p)) && !['room_conflict', 'instructor_conflict'].includes(i.code)
