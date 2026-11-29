import type { Building, Department, Room } from '../hooks/useStaffData'
import type { RoomNow } from './types'

/** Incomplete, duplicate, or unknown live readings are not a measured zero. */
export function occupancySummary(rooms: Pick<Room, 'id' | 'active'>[], readings: Pick<RoomNow, 'room_id' | 'status'>[] | undefined) {
  if (!readings) return null
  const active = rooms.filter(r => r.active)
  const ids = new Set(active.map(r => r.id))
  const relevant = readings.filter(r => ids.has(r.room_id))
  const byId = new Map(relevant.map(r => [r.room_id, r.status]))
  if (byId.size !== active.length || relevant.length !== active.length || relevant.some(r => !['available', 'occupied', 'needs_approval', 'unavailable'].includes(r.status))) return null
  return { occupied: relevant.filter(r => r.status === 'occupied').length, total: active.length }
}

export const validPercent = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 100
/** A missing hourly series must never be converted into measured zero usage. */
export function activityTotal(hours: number[] | undefined): number | null {
  if (!hours || hours.length !== 24 || !hours.every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0)) return null
  return hours.reduce((n, v) => n + v, 0)
}

export function facilityIssues(buildings: Building[], rooms: Room[], departments: Department[]) {
  const active = rooms.filter(r => r.active)
  return {
    emptyBuildings: buildings.filter(b => b.active && !active.some(r => r.building_id === b.id)),
    incompleteRooms: active.filter(r => !r.name?.trim() || !r.code?.trim() || !r.floor_id || !r.capacity || r.capacity < 0 || r.designation === 'unassigned' || (r.designation === 'department' && !r.owner_department_id)),
    unassignedDepartments: departments.filter(d => !active.some(r => r.designation === 'department' && r.owner_department_id === d.id)),
  }
}

/** Join by room ID; names are not unique across buildings. Missing readings stay absent. */
export function leastUsedRooms(rooms: Room[], utilization: Map<string, number>, limit = 5) {
  return rooms.filter(r => r.active && validPercent(utilization.get(r.id))).sort((a, b) => utilization.get(a.id)! - utilization.get(b.id)! || a.code.localeCompare(b.code)).slice(0, limit)
}
