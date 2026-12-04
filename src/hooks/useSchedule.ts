import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { callFunction } from '../lib/functions'
import type { PreviewRow } from '../../supabase/functions/_shared/schedule.ts'

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new Error(error.message)
  return data as T
}

/** What the database tells us about each staged row. It, not the browser, decides what is valid. */
export interface RowAnalysis {
  row: number
  errors: string[]
  needs_approval: boolean
  occurrences: number
  displaces: number
  conflicts: number
  calendar_skipped: number
}
export interface StagedImport { id: string; analysis: RowAnalysis[] }
export interface ImportResult {
  created: number
  pending_approval: number
  displaced: number
  calendar_skipped: number
  skipped: { row: number; date: string; reason: string }[]
  held: number
  held_import: string | null
  no_room: number
}

/** The only fields the database receives for each class. */
export const toRpcRows = (rows: PreviewRow[]) =>
  rows.map((r) => ({ subject: r.subject, course_code: r.course_code ?? '', units: r.units ?? null, day: r.day, start: r.start, end: r.end, room_id: r.no_room ? null : r.room_id, room_text: r.room_text ?? '', no_room: r.no_room === true, section: r.section, program: r.program ?? '', year: r.year ?? '', adviser: r.adviser ?? '', student_count: r.student_count ?? null, instructor: r.instructor ?? null, faculty_id: r.faculty_id ?? null }))

/** Photo or scanned PDF -> DRAFT rows via the AI, which refuses files that are not class schedules. Nothing is saved by this call. */
export const useParseScheduleFile = () =>
  useMutation({
    mutationFn: async (file: File) => {
      const buf = new Uint8Array(await file.arrayBuffer())
      let bin = ''
      for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000))
      return callFunction<{ rows: PreviewRow[]; notes: string[] }>('parse-schedule', { data: btoa(bin) })
    },
  })

export const useStageImport = () =>
  useMutation({
    mutationFn: (a: { importId: string | null; kind: 'csv' | 'excel' | 'pdf' | 'photo' | 'manual'; semester: string; rows: PreviewRow[] }) =>
      a.importId
        ? rpc<StagedImport>('update_schedule_import', { p_import: a.importId, p_semester: a.semester, p_rows: toRpcRows(a.rows) })
        : rpc<StagedImport>('create_schedule_import', { p_kind: a.kind, p_semester: a.semester, p_rows: toRpcRows(a.rows) }),
  })

export function useConfirmImport() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (importId: string) => rpc<ImportResult>('confirm_schedule_import', { p_import: importId }),
    onSuccess: () => qc.invalidateQueries(),
  })
}

export const useCancelImport = () => useMutation({ mutationFn: (importId: string) => rpc<void>('cancel_schedule_import', { p_import: importId }) })

export type ReviewAnswer = { cell_key: string; field: string; code: string; status: 'resolved' | 'dismissed'; label?: string; resolution: Record<string, unknown>; alias?: { kind: 'room' | 'subject' | 'instructor'; alias: string; target: string } }
export type ReviewIssue = { page: number; cell_key: string; field: string; severity: 'red' | 'yellow'; code: string; message: string; extracted_value: string; imported_value: string | null; suggestions: string[] }

/** Stores what was read from the PDF and every flagged cell, then records the head's answers (and aliases) on the server. */
export const useSaveReview = () =>
  useMutation({
    mutationFn: async (a: { importId: string; extracted: unknown; fileName: string; issues: ReviewIssue[]; answers: ReviewAnswer[]; rules?: { text: string; rule: Record<string, unknown> }[] }) => {
      await rpc<number>('save_import_review', { p_import: a.importId, p_extracted: a.extracted, p_file_name: a.fileName, p_issues: a.issues })
      for (const r of a.rules ?? []) await rpc('save_import_rule', { p_id: null, p_rule_text: r.text, p_rule: r.rule })
      if (!a.answers.length) return
      const { data, error } = await supabase.from('import_issues').select('id,cell_key,field,code').eq('import_id', a.importId).eq('status', 'open')
      if (error) throw new Error(error.message)
      for (const ans of a.answers) {
        const row = data?.find((d) => d.cell_key === ans.cell_key && d.field === ans.field && d.code === ans.code)
        if (!row) continue
        await rpc('resolve_import_issue', { p_issue: row.id, p_status: ans.status, p_resolution: ans.resolution, p_alias_kind: ans.alias?.kind ?? null, p_alias: ans.alias?.alias ?? null, p_target: ans.alias?.target ?? null })
      }
    },
  })


/** Sends one typed correction to the AI, which returns one structured command. Nothing is changed or saved by this call. */
export const useImportChat = () =>
  useMutation({
    mutationFn: (a: { text: string; context: { sections: string[]; subjects: { code: string; title: string }[]; rooms: string[] } }) =>
      callFunction<{ command: import('../../supabase/functions/_shared/import-chat.ts').ImportCommand }>('import-chat', a),
  })

/** Everything the head's department taught RoomWise in earlier imports: name and room aliases, and rules. */
export async function loadLearning(): Promise<{ aliases: import('../lib/importLearning').SavedAlias[]; rules: import('../lib/importLearning').SavedRule[] }> {
  const [a, r] = await Promise.all([
    supabase.from('import_aliases').select('id,kind,alias,alias_norm,target,created_at').order('created_at', { ascending: false }),
    supabase.from('import_rules').select('id,rule_text,rule,active,created_at').order('created_at', { ascending: false }),
  ])
  if (a.error) throw new Error(a.error.message)
  if (r.error) throw new Error(r.error.message)
  return { aliases: (a.data ?? []) as never, rules: (r.data ?? []) as never }
}
export const useLearning = () => useQuery({ queryKey: ['import-learning'], queryFn: loadLearning, staleTime: 60_000 })

/** Edit, forget or switch saved answers; each call is role-checked and audited on the server. */
export function useLearningActions() {
  const qc = useQueryClient()
  const done = { onSuccess: () => qc.invalidateQueries({ queryKey: ['import-learning'] }) }
  return {
    update: useMutation({ mutationFn: (a: { id: string; target: string }) => rpc('update_import_alias', { p_id: a.id, p_target: a.target }), ...done }),
    remove: useMutation({ mutationFn: (id: string) => rpc('delete_import_alias', { p_id: id }), ...done }),
    toggle: useMutation({ mutationFn: (r: { id: string; text: string; rule: Record<string, unknown>; on: boolean }) => rpc('save_import_rule', { p_id: r.id, p_rule_text: r.text, p_rule: r.on ? r.rule : null }), ...done }),
  }
}

/** Classes held back by a confirm because they had errors: a draft the head can fix and reserve later. */
export interface HeldImport { id: string; semester_id: string | null; parsed: PreviewRow[]; created_at: string }
export const useHeldImports = (enabled: boolean) =>
  useQuery({
    queryKey: ['held-imports'], enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from('schedule_imports').select('id,semester_id,parsed,created_at')
        .eq('status', 'preview').not('held_from', 'is', null).order('created_at', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as HeldImport[]
    },
  })

export interface DepartmentScheduleImport { id: string; created_at: string; parsed: PreviewRow[] }
export const useDepartmentScheduleImports = (semesterId: string | undefined, enabled: boolean) =>
  useQuery({
    queryKey: ['department-section-schedules', semesterId], enabled: enabled && !!semesterId,
    queryFn: async () => rpc<DepartmentScheduleImport[]>('department_section_schedules', { p_semester: semesterId }),
    staleTime: 30_000,
  })
