import type { PreviewRow } from '../../supabase/functions/_shared/schedule.ts'
import type { DepartmentScheduleImport } from '../hooks/useSchedule'

export interface SectionSchedule {
  program: string
  year: string
  section: string
  adviser: string
  studentCount: number | null
  classes: PreviewRow[]
}

/** Keep the newest confirmed import for each program and section in the selected term. */
export function groupSectionSchedules(imports: DepartmentScheduleImport[]): SectionSchedule[] {
  const sections = new Map<string, SectionSchedule>()
  for (const imported of imports) {
    const groups = new Map<string, PreviewRow[]>()
    for (const row of imported.parsed ?? []) {
      const section = row.section?.trim() || 'Section not provided'
      const program = row.program?.trim() || 'Program not provided'
      const year = row.year?.trim() || ''
      const key = `${program}\u0000${year}\u0000${section}`
      groups.set(key, [...(groups.get(key) ?? []), row])
    }
    for (const [key, classes] of groups) {
      if (sections.has(key)) continue
      const first = classes[0]
      sections.set(key, { program: first.program?.trim() || 'Program not provided', year: first.year?.trim() || '', section: first.section?.trim() || 'Section not provided', adviser: first.adviser?.trim() || '', studentCount: first.student_count ?? null, classes })
    }
  }
  return [...sections.values()].sort((a, b) => a.program.localeCompare(b.program) || a.year.localeCompare(b.year) || a.section.localeCompare(b.section))
}
