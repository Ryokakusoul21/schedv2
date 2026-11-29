/** Academic years derived from semester dates; the active term is decided by today's date (decision 2026-11-22). */

export type Level = 'college' | 'senior_high' | 'junior_high' | 'elementary' | 'pre_elementary'
export interface Term { id: string; kind: 'semester' | 'exam_week'; label: string; start_date: string; end_date: string; level?: Level | null }

/** Levels in display order, each with its standard terms. */
export const LEVELS: { v: Level; label: string; terms: string[]; hint: string }[] = [
  { v: 'college', label: 'College', terms: ['First Semester', 'Second Semester', 'Summer'], hint: 'Semesters and summer' },
  { v: 'senior_high', label: 'Senior High School', terms: ['First Quarter', 'Second Quarter', 'Third Quarter', 'Fourth Quarter'], hint: 'First to fourth quarter' },
  { v: 'junior_high', label: 'Junior High School', terms: ['First Quarter', 'Second Quarter', 'Third Quarter', 'Fourth Quarter'], hint: 'First to fourth quarter' },
  { v: 'elementary', label: 'Elementary', terms: ['First Quarter', 'Second Quarter', 'Third Quarter', 'Fourth Quarter'], hint: 'First to fourth quarter' },
  { v: 'pre_elementary', label: 'Pre-elementary', terms: ['First Quarter', 'Second Quarter', 'Third Quarter', 'Fourth Quarter'], hint: 'First to fourth quarter' },
]
export type TermState = 'active' | 'next' | 'upcoming' | 'ended'

/** A school year runs June to May: a term starting in August 2026 belongs to 2026. */
export const yearOf = (date: string) => { const y = Number(date.slice(0, 4)), m = Number(date.slice(5, 7)); return m >= 6 ? y : y - 1 }
export const yearLabel = (y: number) => `${y}–${y + 1}`

/** The academic year containing today, so it changes on its own each June. */
export const currentYear = (today: string) => yearOf(today)

/** Every year that has entries, plus the current one, newest last. */
export function yearsOf(entries: Term[], today: string): number[] {
  return [...new Set([...entries.map(e => yearOf(e.start_date)), currentYear(today)])].sort((a, b) => a - b)
}

/** Terms of one year, ordered, each with its state relative to today. Only one term is 'active', at most one 'next'. */
export function termsFor(entries: Term[], year: number, today: string, level: Level = 'college'): (Term & { state: TermState })[] {
  const terms = entries.filter(e => e.kind === 'semester' && (e.level ?? 'college') === level && yearOf(e.start_date) === year).sort((a, b) => a.start_date.localeCompare(b.start_date))
  const active = terms.find(t => t.start_date <= today && t.end_date >= today)
  const next = active ? undefined : terms.find(t => t.start_date > today)
  return terms.map(t => ({ ...t, state: t === active ? 'active' : t === next ? 'next' : t.end_date < today ? 'ended' : 'upcoming' }))
}

/** Whole days between two YYYY-MM-DD dates. */
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5)
