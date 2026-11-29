// Pure logic behind the merged Buildings / Rooms screens: labels, summaries, search, sorting, CSV export, CSV import rules, and the
// room timetable layout. No React and no network, so it is tested directly (scripts/test-ui.mjs).
import type { Building, BuildingStatus, Department, Designation, Floor, Room, RoomStatusValue } from '../hooks/useStaffData'

// ---------------- labels ----------------
export const PURPOSES: [string, string][] = [['academic', 'Academic'], ['administrative', 'Administrative'], ['science_technology', 'Science and technology'], ['support', 'Support services'], ['other', 'Other']]
export const BUILDING_STATUSES: [BuildingStatus, string][] = [['operational', 'Operational'], ['limited', 'Limited'], ['closed', 'Closed']]
export const ROOM_TYPES: [string, string][] = [['classroom', 'Classroom'], ['lecture_hall', 'Lecture hall'], ['laboratory', 'Science laboratory'], ['computer_lab', 'Computer laboratory'], ['conference_room', 'Conference room'], ['auditorium', 'Auditorium'], ['other', 'Other']]
export const ROOM_STATUSES: [RoomStatusValue, string][] = [['available', 'Available'], ['maintenance', 'Under maintenance'], ['unavailable', 'Unavailable']]
const lookup = (list: [string, string][], v: string) => list.find(([k]) => k === v)?.[1] ?? v
export const purposeLabel = (v: string) => lookup(PURPOSES, v)
export const buildingStatusLabel = (v: string) => lookup(BUILDING_STATUSES, v)
export const typeLabel = (v: string) => lookup(ROOM_TYPES, v)
export const roomStatusLabel = (v: string) => lookup(ROOM_STATUSES, v)

const pad = (n: number) => String(n).padStart(2, '0')
export const hhmm = (t: string) => (t ?? '').slice(0, 5)
const to12 = (t: string) => { const [h, m] = hhmm(t).split(':').map(Number); return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}` }
export const fmtHours = (opens: string, closes: string) => `${to12(opens)} to ${to12(closes)}`

/** A room is OPEN for booking only when it is active, available, and has been designated. */
export const roomIsOpen = (r: Room) => r.active && r.status === 'available' && r.designation !== 'unassigned'

/** The label on a room's designation chip. */
export function designationLabel(r: Pick<Room, 'designation' | 'owner_department_id'>, depts: Pick<Department, 'id' | 'name'>[]): string {
  if (r.designation === 'department') return depts.find((d) => d.id === r.owner_department_id)?.name ?? 'Department'
  return r.designation === 'shared' ? 'General / Shared' : 'Unassigned'
}

// ---------------- summaries ----------------
export interface BuildingStats { rooms: number; floors: number; seats: number; notOpen: number }
export function statsFor(b: Pick<Building, 'id'>, floors: Floor[], rooms: Room[]): BuildingStats {
  const mine = rooms.filter((r) => r.building_id === b.id && r.active)
  return { rooms: mine.length, floors: floors.filter((f) => f.building_id === b.id).length, seats: mine.reduce((n, r) => n + r.capacity, 0), notOpen: mine.filter((r) => !roomIsOpen(r)).length }
}

export interface CampusSummary { buildings: number; floors: number; rooms: number; seats: number; operational: number; notOpenRooms: number }
/** "Fully operational" = a building marked Operational whose active rooms are all open. */
export function summarize(buildings: Building[], floors: Floor[], rooms: Room[]): CampusSummary {
  const live = buildings.filter((b) => b.active)
  const per = live.map((b) => ({ b, s: statsFor(b, floors, rooms) }))
  return {
    buildings: live.length, floors: per.reduce((n, x) => n + x.s.floors, 0), rooms: per.reduce((n, x) => n + x.s.rooms, 0), seats: per.reduce((n, x) => n + x.s.seats, 0),
    operational: per.filter((x) => x.b.status === 'operational' && x.s.notOpen === 0).length, notOpenRooms: per.reduce((n, x) => n + x.s.notOpen, 0),
  }
}

// ---------------- search, filter, sort ----------------
const norm = (s: string) => (s ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')

export function buildingCampus(b: Pick<Building, 'name' | 'code' | 'campus'>): string {
  const code = b.code?.trim().toUpperCase()
  const name = b.name.trim()
  if (code === 'ANX' || /^annex(?: B)?$/i.test(name)) return 'Annex B'
  if (/^[A-D]$/.test(code) || /^building [A-D]$/i.test(name)) return 'Granby Main'
  return b.campus === 'Annex' ? 'Annex B' : b.campus || ''
}

export function filterBuildings(buildings: Building[], rooms: Room[], f: { q: string; purpose: string; status: string }): Building[] {
  const q = norm(f.q.trim())
  return buildings.filter((b) => {
    if (!b.active) return false
    if (f.purpose && b.purpose !== f.purpose) return false
    if (f.status && b.status !== f.status) return false
    if (!q) return true
    if ([b.name, b.code, b.location, buildingCampus(b)].some((x) => norm(x).includes(q))) return true
    return rooms.some((r) => r.building_id === b.id && r.active && (norm(r.code).includes(q) || norm(r.name).includes(q)))
  })
}

export type BuildingSort = 'code' | 'name' | 'rooms' | 'seats'
export function sortBuildings(list: Building[], key: BuildingSort, stats: Map<string, BuildingStats>): Building[] {
  const s = (b: Building) => stats.get(b.id) ?? { rooms: 0, floors: 0, seats: 0, notOpen: 0 }
  const by: Record<BuildingSort, (a: Building, b: Building) => number> = {
    code: (a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }),
    name: (a, b) => a.name.localeCompare(b.name),
    rooms: (a, b) => s(b).rooms - s(a).rooms || a.code.localeCompare(b.code),
    seats: (a, b) => s(b).seats - s(a).seats || a.code.localeCompare(b.code),
  }
  return [...list].sort(by[key])
}

export type RoomFilter = 'all' | 'available' | 'maintenance' | 'unavailable'
export function filterRooms(rooms: Room[], f: { q: string; dept: string; status: RoomFilter; showArchived: boolean }, depts: Pick<Department, 'id' | 'name'>[]): Room[] {
  const q = norm(f.q.trim())
  return rooms.filter((r) => {
    if (!f.showArchived && !r.active) return false   // archived rooms are hidden unless asked for
    if (f.status !== 'all' && r.status !== f.status) return false
    if (f.dept === 'shared' && r.designation !== 'shared') return false
    if (f.dept === 'unassigned' && r.designation !== 'unassigned') return false
    if (f.dept && f.dept !== 'shared' && f.dept !== 'unassigned' && r.owner_department_id !== f.dept) return false
    if (!q) return true
    const hay = [r.code, r.name, typeLabel(r.room_type), roomStatusLabel(r.status), designationLabel(r, depts), ...r.equipment].map(norm)
    return hay.some((h) => h.includes(q))
  })
}

// ---------------- CSV export ----------------
/** One CSV cell. Quoted when needed, and neutralised against spreadsheet formula injection (a name like "=HYPERLINK(...)"). */
export function csvCell(v: unknown): string {
  let s = v == null ? '' : String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
export const toCsv = (rows: unknown[][]) => '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n' // BOM so Excel reads UTF-8

export function buildingsCsv(list: Building[], stats: Map<string, BuildingStats>): string {
  return toCsv([['Code', 'Building', 'Location', 'Purpose', 'Status', 'Floors', 'Rooms', 'Seats', 'Opens', 'Closes'],
    ...list.map((b) => { const s = stats.get(b.id); return [b.code, b.name, b.location, purposeLabel(b.purpose), buildingStatusLabel(b.status), s?.floors ?? 0, s?.rooms ?? 0, s?.seats ?? 0, hhmm(b.opens_at), hhmm(b.closes_at)] })])
}
export function roomsCsv(b: Building, floors: Floor[], rooms: Room[], depts: Pick<Department, 'id' | 'name'>[]): string {
  const floorName = (id: string) => floors.find((f) => f.id === id)?.name ?? ''
  return toCsv([['Building', 'Floor', 'Room number', 'Room name', 'Type', 'Seats', 'Status', 'Designation', 'Equipment', 'Archived'],
    ...rooms.filter((r) => r.building_id === b.id).sort((x, y) => x.floor - y.floor || x.code.localeCompare(y.code, undefined, { numeric: true }))
      .map((r) => [b.name, floorName(r.floor_id), r.code, r.name, typeLabel(r.room_type), r.capacity, roomStatusLabel(r.status), designationLabel(r, depts), r.equipment.join('; '), r.active ? 'No' : 'Yes'])])
}

// ---------------- CSV import of rooms ----------------
export const ROOM_IMPORT_TEMPLATE = 'building,floor,room_number,room_name,seats,type,status,designation,equipment\nMAIN,3,MAIN-301,Biology laboratory,35,Science laboratory,Available,Computer Science,"Projector; Air conditioning"\nMAIN,Ground Floor,MAIN-102,Faculty room,12,Classroom,Available,General / Shared,Whiteboard\n'

const FLOOR_WORDS: Record<string, number> = { basement: 0, ground: 1, 'ground floor': 1, first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10 }
export function floorLevelFromText(text: string, floors: Floor[]): number | null {
  const t = norm(text.trim()); if (!t) return null
  const named = floors.find((f) => norm(f.name) === t); if (named) return named.level
  if (/^-?\d{1,2}$/.test(t)) return Number(t)
  const word = t.replace(/\s*floor$/, ''); return word in FLOOR_WORDS ? FLOOR_WORDS[word] : t in FLOOR_WORDS ? FLOOR_WORDS[t] : null
}

export interface RoomImportRow {
  line: number
  problems: string[]
  value: { code: string; name: string; building_id: string; floor: number; capacity: number; room_type: string; status: RoomStatusValue; designation: Designation; owner_department_id: string | null; equipment: string[]; accessible: boolean } | null
  shown: { building: string; floor: string; code: string; name: string; seats: string }
}

const HEAD: Record<string, string[]> = {
  building: ['building', 'bldg', 'buildingcode', 'buildingname'], floor: ['floor', 'level'], code: ['roomnumber', 'roomno', 'room', 'number', 'code'],
  name: ['roomname', 'name'], seats: ['seats', 'capacity'], type: ['type', 'roomtype'], status: ['status'], designation: ['designation', 'department', 'owner', 'owningdepartment'], equipment: ['equipment'],
}
const headKey = (h: string) => { const k = (h ?? '').toLowerCase().replace(/[^a-z]/g, ''); return Object.keys(HEAD).find((f) => HEAD[f].includes(k)) }

/** Turns a table of cells (CSV or spreadsheet) into validated room rows. Nothing is saved here: the registrar previews first. */
export function rowsFromRoomTable(table: string[][], ctx: { buildings: Building[]; floors: Floor[]; rooms: Room[]; departments: Department[] }): RoomImportRow[] {
  if (!table.length) return []
  const recognised = table[0].map(headKey)
  const hasHeader = recognised.filter(Boolean).length >= 3
  const map: Record<string, number> = {}
  if (hasHeader) recognised.forEach((f, i) => { if (f && !(f in map)) map[f] = i })
  else ['building', 'floor', 'code', 'name', 'seats', 'type', 'status', 'designation', 'equipment'].forEach((f, i) => { map[f] = i })
  const get = (r: string[], f: string) => (f in map ? (r[map[f]] ?? '').trim() : '')
  const taken = new Set(ctx.rooms.map((r) => r.code.toUpperCase()))
  const out: RoomImportRow[] = []
  ;(hasHeader ? table.slice(1) : table).forEach((r, i) => {
    if (!r.some((c) => (c ?? '').trim())) return
    const line = i + (hasHeader ? 2 : 1), problems: string[] = []
    const bText = get(r, 'building'), b = ctx.buildings.find((x) => x.active && (norm(x.code) === norm(bText) || norm(x.name) === norm(bText)))
    if (!b) problems.push(bText ? `Building “${bText}” was not found (use its code or exact name)` : 'Building is missing')
    const fText = get(r, 'floor'), level = b ? floorLevelFromText(fText, ctx.floors.filter((f) => f.building_id === b.id)) : floorLevelFromText(fText, [])
    if (level === null || level < -3 || level > 50) problems.push(fText ? `Could not read the floor “${fText}” (use a number like 3, or a name like Third Floor)` : 'Floor is missing')
    const code = get(r, 'code').toUpperCase()
    if (!/^[A-Z0-9-]{1,40}$/.test(code)) problems.push(code ? 'Room number may use only letters, numbers and dashes' : 'Room number is missing')
    else if (taken.has(code)) problems.push(`Room number ${code} already exists`)
    const name = get(r, 'name'); if (!name || name.length > 80) problems.push(name ? 'Room name is too long (80 max)' : 'Room name is missing')
    const seats = Number(get(r, 'seats')); if (!Number.isInteger(seats) || seats < 1 || seats > 2000) problems.push('Seats must be a whole number from 1 to 2000')
    const tText = get(r, 'type'), type = tText ? ROOM_TYPES.find(([k, l]) => norm(k) === norm(tText) || norm(l) === norm(tText))?.[0] : 'classroom'
    if (!type) problems.push(`Unknown room type “${tText}”`)
    const sText = get(r, 'status'), status = sText ? ROOM_STATUSES.find(([k, l]) => norm(k) === norm(sText) || norm(l) === norm(sText))?.[0] : 'available'
    if (!status) problems.push(`Unknown status “${sText}”`)
    const dText = get(r, 'designation'); let designation: Designation = 'unassigned', owner: string | null = null
    if (dText && !['unassigned', 'none'].includes(norm(dText))) {
      if (['shared', 'general', 'generalshared', 'general/shared', 'general / shared'].includes(norm(dText))) designation = 'shared'
      else { const d = ctx.departments.find((x) => norm(x.name) === norm(dText)); if (d) { designation = 'department'; owner = d.id } else problems.push(`Department “${dText}” was not found`) }
    }
    const equipment = [...new Set(get(r, 'equipment').split(/[;,]/).map((x) => x.trim().toLowerCase()).filter(Boolean))].slice(0, 12)
    if (code && !problems.some((p) => /Room number/.test(p))) taken.add(code) // catches duplicates inside the same file
    out.push({ line, problems, shown: { building: bText, floor: fText, code, name, seats: get(r, 'seats') },
      value: problems.length || !b || level === null || !type || !status ? null : { code, name, building_id: b.id, floor: level, capacity: seats, room_type: type, status, designation, owner_department_id: owner, equipment, accessible: false } })
  })
  return out
}

// ---------------- room timetable layout ----------------
const MANILA = 8 * 3_600_000
const manilaParts = (iso: string) => { const d = new Date(new Date(iso).getTime() + MANILA); return { key: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`, minutes: d.getUTCHours() * 60 + d.getUTCMinutes() } }
const addDaysKey = (key: string, n: number) => { const d = new Date(key + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
/** Monday of the week containing a Manila calendar date (YYYY-MM-DD). */
export function weekStart(dateKey: string): string { const d = new Date(dateKey + 'T00:00:00Z'); return addDaysKey(dateKey, -((d.getUTCDay() + 6) % 7)) }
export const shiftWeek = (start: string, weeks: number) => addDaysKey(start, 7 * weeks)
export const weekDays = (start: string, includeSunday = false) => Array.from({ length: includeSunday ? 7 : 6 }, (_, i) => addDaysKey(start, i))

export interface BlockBox { day: string; top: number; height: number; kind: string; status: string; from: string; to: string }
/** Places busy blocks on a day grid between the building's opening and closing time (percentages), clipping anything outside. */
export function layoutBlocks(blocks: { starts: string; ends: string; kind: string; status: string }[], opens: string, closes: string): BlockBox[] {
  const o = Number(hhmm(opens).slice(0, 2)) * 60 + Number(hhmm(opens).slice(3)), c = Number(hhmm(closes).slice(0, 2)) * 60 + Number(hhmm(closes).slice(3)), span = c - o
  const out: BlockBox[] = []
  for (const b of blocks) {
    const s = manilaParts(b.starts), e = manilaParts(b.ends)
    if (s.key !== e.key) continue // a booking that crosses midnight is not placed on the grid
    const from = Math.max(s.minutes, o), to = Math.min(e.minutes, c)
    if (to <= from) continue
    out.push({ day: s.key, top: ((from - o) / span) * 100, height: ((to - from) / span) * 100, kind: b.kind, status: b.status, from: `${pad(Math.floor(from / 60))}:${pad(from % 60)}`, to: `${pad(Math.floor(to / 60))}:${pad(to % 60)}` })
  }
  return out
}

// ---------------- floors ----------------
const ORDINALS = ['', 'Ground Floor', 'Second Floor', 'Third Floor', 'Fourth Floor', 'Fifth Floor', 'Sixth Floor', 'Seventh Floor', 'Eighth Floor', 'Ninth Floor', 'Tenth Floor']
/** Suggested name for a floor level (matches the database's naming: 1 = Ground Floor, 2 = Second Floor ...). */
export const floorName = (level: number) => (level >= 1 && level <= 10 ? ORDINALS[level] : level === 0 ? 'Basement' : level < 0 ? `Basement ${1 - level}` : `Floor ${level}`)
/** The level to suggest for a new floor: one above the highest existing floor (1 when there are none). */
export const nextLevel = (floors: { level: number }[]) => (floors.length ? Math.max(...floors.map((f) => f.level)) + 1 : 1)
