import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { callFunction } from '../lib/functions'
import { parseRange } from '../lib/format'
import type { AccountEmailStatus, AdminUser, Profile } from '../lib/types'

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new Error(error.message)
  return data as T
}
/** Throws a readable error for table writes. */
const ok = <T,>(r: { data: T; error: { message: string } | null }): T => {
  if (r.error) throw new Error(r.error.message)
  return r.data
}

// ---------- dashboards ----------
export interface HeadDash {
  department: string | null; full_name: string; rooms: number; approvals_waiting: number
  utilization_pct: number; no_show_pct: number | null; flags: number; util_by_day: number[]
  schedule: { classes: number; last_import: string | null }
}
export interface RegistrarDash {
  buildings: number; rooms: number; departments: number; shared_rooms: number
  util_by_building: { name: string; pct: number }[]; peak_hours: number[]; least_used: { name: string; pct: number }[]
  attention: { maintenance: number; overdue_approvals: number; shared_flags: number }
}
export interface AdminDash {
  active_users: number; awaiting_role: number
  by_role: { admin: number; registrar: number; dept_head: number; faculty: number }
  recent: { action: string; detail: { name?: string; to?: string[] }; at: string }[]
}
export const useHeadDash = () => useQuery({ queryKey: ['head-dash'], queryFn: () => rpc<HeadDash>('head_dashboard'), refetchInterval: 60_000 })
export const useRegistrarDash = () => useQuery({ queryKey: ['registrar-dash'], queryFn: () => rpc<RegistrarDash>('registrar_dashboard'), refetchInterval: 60_000 })
export const useAdminDash = () => useQuery({ queryKey: ['admin-dash'], queryFn: () => rpc<AdminDash>('admin_dashboard'), refetchInterval: 60_000 })
export const useUnread = () => useQuery({ queryKey: ['unread'], queryFn: () => rpc<number>('unread_notifications'), refetchInterval: 30_000 })

// ---------- reference data ----------
export type BuildingPurpose = 'academic' | 'administrative' | 'science_technology' | 'support' | 'other'
export type BuildingStatus = 'operational' | 'limited' | 'closed'
export type RoomStatusValue = 'available' | 'maintenance' | 'unavailable'
export type Designation = 'unassigned' | 'shared' | 'department'
export interface Building {
  campus?: string | null
  id: string; code: string; name: string; location: string; purpose: BuildingPurpose; status: BuildingStatus
  opens_at: string; closes_at: string; photo_path: string | null; active: boolean
  width_m: number | null; length_m: number | null // times arrive as "HH:MM:SS"
}
export interface Floor { id: string; building_id: string; level: number; name: string }
interface FloorPlanGeometry { x: number; y: number; w: number; h: number; rotation: 0 | 90 }
export type FloorPlanItem =
  | ({ id: string; kind: 'room'; room_id: string } & FloorPlanGeometry)
  | ({ id: string; kind: 'feature'; feature: 'corridor' | 'stairs' | 'entrance' | 'elevator' | 'restroom'; direction?: 'up' | 'down'; room_id?: never } & FloorPlanGeometry)
  | ({ id: string; kind: 'feature'; feature: 'storage' | 'office'; label: string; room_id?: never } & FloorPlanGeometry)
  | ({ id: string; kind: 'wall' } & FloorPlanGeometry)
  | { id: string; kind: 'opening'; opening: 'door' | 'window'; room_id: string; side: 'north' | 'east' | 'south' | 'west'; offset: number; span: number; swing: 'left' | 'right' }
  | ({ id: string; kind: 'furniture'; furniture: 'desk' | 'chair' | 'computer' | 'teacher_table' | 'whiteboard' | 'aircon' | 'server_rack'; room_id: string } & FloorPlanGeometry)
export interface FloorPlanRecord { floor_id: string; layout: FloorPlanItem[]; source_image_path?: string | null; scale_x_m_per_unit?: number | null; scale_y_m_per_unit?: number | null; published_at?: string; updated_at?: string }
export interface Department { id: string; name: string; head_id: string | null; deputy_id: string | null; programs?: string[]; active: boolean }
export interface ManagedProgram { id: string; name: string; archived: boolean }
export interface ManagedDepartment extends Pick<Department,'id'|'name'|'active'> {
  programs: ManagedProgram[]; rooms: number; room_list:{id:string;code:string;name:string;active:boolean}[]; accounts: number; bookings: number; schedule_imports: number; leadership_assignments: number
}
export interface Room {
  id: string; code: string; short_code: string; name: string; building_id: string; floor_id: string; floor: number; capacity: number
  equipment: string[]; accessible: boolean; owner_department_id: string | null; designation: Designation; status: RoomStatusValue
  under_maintenance: boolean; active: boolean; room_type: string; reference_photo_path: string | null
}
export type AcademicLevel = 'college' | 'senior_high' | 'junior_high' | 'elementary' | 'pre_elementary'
export interface CalendarEntry { id: string; kind: 'semester' | 'exam_week'; label: string; start_date: string; end_date: string; level: AcademicLevel | null }

const table = <T,>(key: string, name: string, order: string) =>
  (enabled = true) => useQuery({ queryKey: [key], enabled, queryFn: async () => ok(await supabase.from(name).select('*').order(order)) as T[] })
export const useBuildings = table<Building>('buildings', 'buildings', 'name')
export function useDepartments(enabled = true, includeArchived = false) {
  return useQuery({ queryKey: ['departments', includeArchived], enabled, queryFn: async () => {
    let q = supabase.from('departments').select('id,name,head_id,deputy_id,programs,active').order('name')
    if (!includeArchived) q = q.eq('active', true)
    return ok(await q) as Department[]
  } })
}
export function useDepartmentManagement(enabled = true) {
  return useQuery({ queryKey: ['department-management'], enabled, queryFn: async () => rpc<{ departments: ManagedDepartment[] }>('department_management_overview') })
}
export function useManageDepartmentStructure() {
  const qc=useQueryClient()
  return useMutation({
    mutationFn:(args:{action:string;department?:string;program?:string;name?:string;target?:string})=>rpc<{ok:true}>('manage_department_structure',{
      p_action:args.action,p_department:args.department??null,p_program:args.program??null,p_name:args.name??null,p_target:args.target??null,
    }),
    onSuccess:()=>{
      for(const key of ['department-management','departments','people','admin-users','profile','registrar-dash','department-schedules','analytics'])
        void qc.invalidateQueries({queryKey:[key]})
    },
  })
}
export const useRoomList = table<Room>('rooms', 'rooms', 'name')
export const useFloors = table<Floor>('floors', 'floors', 'level')
export const usePublishedFloorPlans = (enabled = true) => useQuery({
  queryKey: ['floor-plans'], enabled,
  queryFn: async () => ok(await supabase.from('floor_plan_layouts').select('floor_id,layout,source_image_path,scale_x_m_per_unit,scale_y_m_per_unit,published_at')) as FloorPlanRecord[],
})
export const useFloorPlanDrafts = (enabled = true) => useQuery({
  queryKey: ['floor-plan-drafts'], enabled,
  queryFn: async () => ok(await supabase.from('floor_plan_drafts').select('floor_id,layout,source_image_path,scale_x_m_per_unit,scale_y_m_per_unit,updated_at')) as FloorPlanRecord[],
})
export function useSaveFloorPlanDraft() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ floorId, layout, sourceImagePath, scaleX, scaleY }: { floorId: string; layout: FloorPlanItem[]; sourceImagePath: string | null; scaleX: number | null; scaleY: number | null }) => rpc<void>('save_floor_plan_draft', { p_floor: floorId, p_layout: layout, p_source_image_path: sourceImagePath, p_scale_x_m_per_unit: scaleX, p_scale_y_m_per_unit: scaleY }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['floor-plan-drafts'] }),
  })
}
export function usePublishFloorPlan() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (floorId: string) => rpc<void>('publish_floor_plan', { p_floor: floorId }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['floor-plans'] }); void qc.invalidateQueries({ queryKey: ['floor-plan-drafts'] }) },
  })
}
/** Registrar: utilization (%) of every active room over the last 30 days, against its building's opening hours. */
export const useRoomUtilization = (refetchInterval: number | false = false) => useQuery({
  queryKey: ['room-utilization'], staleTime: 60_000, refetchInterval,
  queryFn: async () => { const rows = await rpc<{ room_id: string; pct: number }[]>('room_utilization'); return new Map(rows.map((r) => [r.room_id, r.pct])) },
})
/** Registrar: when a room is busy and what kind of booking it is (no names or titles). */
export interface BusyBlock { starts: string; ends: string; kind: 'class' | 'event' | 'adhoc'; status: string }
export const useBusyBlocks = (room: string | null, from: string, to: string) => useQuery({
  queryKey: ['busy', room, from, to], enabled: !!room,
  queryFn: () => rpc<BusyBlock[]>('room_busy_blocks', { p_room: room, p_from: from, p_to: to }),
})
/** People the current user may see (the database decides which rows). Never includes email. */
export const usePeople = () => useQuery({ queryKey: ['people'], queryFn: async () => ok(await supabase.from('profiles').select('id,full_name,department_id,roles,active').order('full_name')) as Profile[] })
export const useScheduleFaculty = (departmentId: string | null | undefined) => useQuery({
  queryKey: ['schedule-faculty', departmentId], enabled: !!departmentId,
  queryFn: async () => ok(await supabase.from('profiles').select('id,full_name').eq('department_id', departmentId!).eq('active', true).contains('roles', ['faculty']).order('full_name')) as { id: string; full_name: string }[],
})
/** Super Administrator only: every account including email (the database refuses anyone else). */
export const useAdminUsers = () => useQuery({ queryKey: ['admin-users'], queryFn: () => rpc<AdminUser[]>('admin_users'), refetchInterval: 15_000 })
export const useCalendar = table<CalendarEntry>('calendar', 'academic_calendar', 'start_date')

/** Insert / update / delete on a table; all writes are authorised by Row Level Security, not by the UI. */
export function useWrite(name: string, keys: string[]) {
  const qc = useQueryClient()
  const done = () => {
    keys.forEach((k) => qc.invalidateQueries({ queryKey: [k] }))
    qc.invalidateQueries({ queryKey: ['registrar-dash'] }); qc.invalidateQueries({ queryKey: ['admin-dash'] })
    if (name === 'departments') {
      qc.invalidateQueries({ queryKey: ['people'] }); qc.invalidateQueries({ queryKey: ['admin-users'] }); qc.invalidateQueries({ queryKey: ['profile'] })
    }
  }
  return {
    insert: useMutation({ mutationFn: async (row: Record<string, unknown>) => ok(await supabase.from(name).insert(row)), onSuccess: done }),
    update: useMutation({ mutationFn: async (a: { id: string; patch: Record<string, unknown> }) => ok(await supabase.from(name).update(a.patch).eq('id', a.id)), onSuccess: done }),
    remove: useMutation({ mutationFn: async (id: string) => ok(await supabase.from(name).delete().eq('id', id)), onSuccess: done }),
  }
}

// ---------- room QR ----------
export const roomQrLink = (room: string) => rpc<string>('room_qr_link', { p_room: room })
export const revokeRoomQr = (room: string) => rpc<void>('revoke_room_qr', { p_room: room })

// ---------- head: provisional walk-ins ----------
export interface ProvisionalRow { id: string; title: string; time_range: string; rooms: { name: string }; profiles: { full_name: string } }
export function useProvisional(departmentId: string | null | undefined) {
  return useQuery({
    queryKey: ['provisional', departmentId], enabled: !!departmentId,
    queryFn: async () => ok(await supabase.from('bookings').select('id,title,time_range,rooms!inner(name,owner_department_id),profiles!user_id(full_name)')
      .eq('status', 'provisional').eq('rooms.owner_department_id', departmentId!).order('time_range')) as unknown as ProvisionalRow[],
  })
}
export function useRevokeProvisional() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: (id: string) => rpc<void>('revoke_provisional', { p_booking: id }), onSuccess: () => qc.invalidateQueries() })
}

export interface ClassRow { id: string; title: string; time_range: string; status: string; rooms: { name: string } }
export function useDeptClasses(departmentId: string | null | undefined) {
  return useQuery({
    queryKey: ['classes', departmentId], enabled: !!departmentId,
    queryFn: async () => ok(await supabase.from('bookings').select('id,title,time_range,status,rooms(name)')
      .eq('department_id', departmentId!).eq('kind', 'class').in('status', ['confirmed', 'pending']).overlaps('time_range', `[${new Date().toISOString()},)`).order('time_range').limit(200)) as unknown as ClassRow[],
  })
}

export interface ScheduleClassRow { id: string; title: string; time_range: string; status: 'confirmed'; rooms: { name: string; code: string } | null }
const manilaStart = (day: string) => new Date(`${day}T00:00:00+08:00`).toISOString()
export function useScheduleClasses(from: string, to: string, departmentId: string | null, facultyId: string | null, enabled = true) {
  return useQuery({
    queryKey: ['schedule-classes', from, to, departmentId, facultyId],
    enabled: enabled && from <= to && (!!departmentId !== !!facultyId),
    staleTime: 30_000,
    queryFn: async () => {
      let query = supabase.from('bookings').select('id,title,time_range,status,rooms!inner(name,code)')
        .eq('kind', 'class').eq('status', 'confirmed')
        .overlaps('time_range', `[${manilaStart(from)},${manilaStart(new Date(Date.parse(`${to}T00:00:00Z`) + 864e5).toISOString().slice(0, 10))})`)
        .order('time_range').limit(5000)
      query = departmentId ? query.eq('department_id', departmentId) : query.eq('instructor_id', facultyId!)
      // Classes that need no room (on-the-job training, thesis) live in their own table and show without a room.
      let sessions = supabase.from('class_sessions').select('id,title,time_range')
        .overlaps('time_range', `[${manilaStart(from)},${manilaStart(new Date(Date.parse(`${to}T00:00:00Z`) + 864e5).toISOString().slice(0, 10))})`)
        .order('time_range').limit(5000)
      sessions = departmentId ? sessions.eq('department_id', departmentId) : sessions.eq('instructor_id', facultyId!)
      const [booked, unroomed] = await Promise.all([query, sessions])
      const rooms = ok(booked) as unknown as ScheduleClassRow[]
      const none = (ok(unroomed) as unknown as { id: string; title: string; time_range: string }[]).map((x) => ({ ...x, status: 'confirmed' as const, rooms: null }))
      return [...rooms, ...none].sort((a, b) => parseRange(a.time_range).start.getTime() - parseRange(b.time_range).start.getTime())
    },
  })
}

// ---------- admin: user management ----------
export function useUpdateProfile() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (a: { id: string; roles: Profile['roles']; department_id: string | null; head_department_id: string | null }) => rpc<void>('admin_save_user', {
      p_user: a.id, p_roles: a.roles, p_department: a.department_id, p_head_department: a.head_department_id,
    }),
    onSuccess: () => {
      for (const key of ['people', 'admin-users', 'admin-dash', 'departments', 'registrar-dash', 'department-schedules'])
        void qc.invalidateQueries({ queryKey: [key] })
    },
  })
}
const refreshPeople = (qc: ReturnType<typeof useQueryClient>) => { qc.invalidateQueries({ queryKey: ['people'] }); qc.invalidateQueries({ queryKey: ['admin-users'] }); qc.invalidateQueries({ queryKey: ['admin-dash'] }); qc.invalidateQueries({ queryKey: ['account-analytics'] }) }

/** Emails a temporary password (new account or reset). The server makes it; the browser never sees it. */
async function sendTempPassword(profileId: string) {
  try {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session?.access_token) return { emailed: false, email_status: 'failed' as const, email_reason: 'session_missing' }
    const response = await fetch('/api/send-temp-password', {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile_id: profileId }),
    })
    const result = await response.json().catch(() => ({})) as { emailed?: boolean; email_status?: AccountEmailStatus; email?: string; reason?: string }
    if (!response.ok) return { emailed: false, email_status: 'failed' as const, email_reason: result.reason ?? `mail_route_http_${response.status}` }
    return { emailed: result.emailed === true, email_status: result.email_status ?? 'failed' as const, email: result.email, email_reason: result.reason }
  } catch {
    return { emailed: false, email_status: 'failed' as const, email_reason: 'mail_route_unavailable' }
  }
}

/** Creates the account, then emails the person a temporary password to replace at first sign-in. */
export function useCreateUser() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (b: { email: string; full_name: string; department_id: string | null; roles: string[] }) => {
      const created = await callFunction<{ id: string }>('admin-create-user', b)
      return { ...created, ...await sendTempPassword(created.id) }
    },
    onSuccess: () => refreshPeople(qc),
  })
}

/** Emails the person a new temporary password. */
export function useResetPassword() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (userId: string) => sendTempPassword(userId),
    onSuccess: () => refreshPeople(qc),
  })
}

/** Activates or deactivates an account AND blocks or unblocks the login itself. */
export function useSetActive() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (a: { id: string; active: boolean }) => callFunction<{ ok: true }>('set-user-active', { user_id: a.id, active: a.active }),
    onSuccess: () => refreshPeople(qc),
  })
}

/** Head of Department: confirmed bookings in the department's own rooms over the next 7 days (RLS: can_review_room). */
export interface DeptBookingRow { id: string; time_range: string; kind: string; rooms: { name: string; owner_department_id: string } }
export function useDeptRoomBookings(departmentId: string | null | undefined) {
  return useQuery({
    queryKey: ['dept-room-bookings', departmentId], enabled: !!departmentId, refetchInterval: 60_000,
    queryFn: async () => {
      const now = new Date(), week = new Date(now.getTime() + 7 * 864e5)
      return ok(await supabase.from('bookings').select('id,time_range,kind,rooms!inner(name,owner_department_id)')
        .eq('rooms.owner_department_id', departmentId!).eq('status', 'confirmed')
        .overlaps('time_range', `[${now.toISOString()},${week.toISOString()})`).limit(1000)) as unknown as DeptBookingRow[]
    },
  })
}

// ---------- analytics (migration 0010; aggregates only) ----------
export type AnalyticsScope = 'campus' | 'department'
export interface Analytics {
  scope: AnalyticsScope; from: string; to: string; days: number; rooms: number; bookings: number; booked_hours: number
  available_hours: number
  utilization_pct: number | null
  by_building: { name: string; rooms: number; booked_hours: number; available_hours: number; pct: number | null }[]
  by_room: { code: string; name: string; building: string; bookings: number; booked_hours: number; available_hours: number; pct: number | null }[]
  utilization_by_department: { department: string; rooms: number; booked_hours: number; available_hours: number; pct: number | null }[]
  heatmap: number[][]
  trend: { date: string; hours: number }[]
  by_source: { form: number; nlp: number; qr: number; schedule: number }
  by_kind: { class: number; event: number; adhoc: number }
  approvals: { requests: number; approved: number; declined: number; pending: number; overdue: number; escalated: number; median_hours: number | null }
  approvals_by_department: { department: string; requests: number; approved: number; declined: number; pending: number; overdue: number; median_hours: number | null }[] | null
  no_show: { released: number; checked_in: number; walk_ins: number }
  flags: number; waitlist: number
  demand_by_department: { department: string; requests: number }[] | null
}
export interface DepartmentOperationsAnalytics {
  department: string
  faculty_count: number
  active_count: number
  inactive_count: number
  faculty: { id: string; name: string; active: boolean; bookings: number; classes: number; booked_hours: number }[]
  rooms: { id: string; code: string; name: string; class_hours: number; other_hours: number; bookings: number }[]
  schedule: { confirmed_classes: number; by_day: { day: number; classes: number }[] }
}
export interface AccountAnalytics {
  active: number; inactive: number; awaiting_role: number; temporary_password: number; multi_role: number; departments_without_head: number
  by_role: { admin: number; registrar: number; dept_head: number; faculty: number }
  email_delivery: { delivered: number; sent: number; pending: number; failed: number; total: number; success_rate: number | null; by_department: { department: string; delivered: number; sent: number; pending: number; failed: number; total: number; success_rate: number | null }[] }
  monthly: { month: string; new_accounts: number; role_changes: number }[]
}
export const useAnalytics = (from: string, to: string, scope: AnalyticsScope, department: string | null, building: string | null = null, enabled = true) => useQuery({
  queryKey: ['analytics', from, to, scope, department, building], enabled, staleTime: 60_000,
  queryFn: () => rpc<Analytics>('analytics', { p_from: from, p_to: to, p_scope: scope, p_department: department, p_building: building }),
})
export const useAccountAnalytics = (enabled: boolean) => useQuery({ queryKey: ['account-analytics'], enabled, staleTime: 30_000, refetchInterval: 30_000, queryFn: () => rpc<AccountAnalytics>('account_analytics') })
export const useDepartmentOperationsAnalytics = (from: string, to: string, enabled: boolean) => useQuery({
  queryKey: ['department-operations-analytics', from, to], enabled, staleTime: 60_000,
  queryFn: () => rpc<DepartmentOperationsAnalytics>('department_operations_analytics', { p_from: from, p_to: to }),
})

// ---------- registrar: department class schedules (migration 0011; class subjects, rooms, times only) ----------
export interface DeptSchedule { id: string; name: string; programs?: string[]; head: string | null; rooms: number; last_import: string | null; classes_week: number; classes_upcoming: number; by_day: number[]; hours_by_day?: number[]; utilization_pct?: number | null }
export interface DeptClass { room_code: string; room_name: string; starts: string; ends: string; title: string; status: string }
export const useDepartmentSchedules = (weekStart: string) => useQuery({ queryKey: ['dept-schedules', weekStart], staleTime: 60_000, queryFn: () => rpc<DeptSchedule[]>('department_schedules', { p_week_start: weekStart }) })
export const useDepartmentTimetable = (department: string | null, weekStart: string) => useQuery({
  queryKey: ['dept-timetable', department, weekStart], enabled: !!department,
  queryFn: () => rpc<DeptClass[]>('department_timetable', { p_department: department, p_week_start: weekStart }),
})

/** Registrar: scheduled classes per semester (migration 0012). */
export const useTermClassCounts = () => useQuery({ queryKey: ['term-class-counts'], staleTime: 60_000, queryFn: async () => new Map((await rpc<{ semester_id: string; classes: number }[]>('term_class_counts')).map((r) => [r.semester_id, Number(r.classes)])) })
