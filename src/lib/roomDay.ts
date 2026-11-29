import { useQuery } from '@tanstack/react-query'
import { supabase } from './supabase'
import { manilaDate, manilaTime } from './format'

/** Shared types and time maths for the Find a room timeline (migration 0016 room_day). */

export interface DayRoom { id: string; code: string; name: string; room_type: string; capacity: number; building: string; building_code: string; opens_at: string; closes_at: string; available: boolean; needs_approval: boolean }
export interface DayBlock { room_id: string; starts: string; ends: string; kind: 'class' | 'event' | 'adhoc'; status: string; mine: boolean; title: string | null }
export interface RoomDay { date: string; rooms: DayRoom[]; blocks: DayBlock[] }
export type Busy = DayBlock & { from: number; to: number }

export const STEP = 30
export const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m }
export const toHhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
export const label = (m: number) => { const h = Math.floor(m / 60), mm = m % 60; return `${((h + 11) % 12) + 1}${mm ? `:${String(mm).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}` }
export const addDays = (d: string, n: number) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10) }
export const mondayOf = (d: string) => addDays(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7))
export const longDate = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })
export const KIND = { class: 'Class', event: 'Event', adhoc: 'Booked' } as const
export const roomTypeLabel = (type: string) => type.replaceAll('_', ' ')

export function roomDisplayName({ code, name }: { code: string; name: string }) {
  const tail = name.slice(code.length)
  if (name.slice(0, code.length).toLowerCase() === code.toLowerCase() && (!tail || /^[\s·:–—-]/.test(tail))) {
    return tail.replace(/^[\s·:–—-]+/, '')
  }
  return name
}

export const roomDayQuery = (date: string) => ({
  queryKey: ['room-day', date], refetchInterval: 30_000,
  queryFn: async () => { const { data, error } = await supabase.rpc('room_day', { p_date: date }); if (error) throw new Error(error.message); return data as RoomDay },
})
export const useRoomDay = (date: string, enabled = true) => useQuery({ ...roomDayQuery(date), enabled: enabled && !!date })

export function currentMinute(date: string, now = new Date().toISOString()) {
  const today = manilaDate(now)
  return date === today ? toMin(manilaTime(now)) : date < today ? 24 * 60 : -1
}

export const overlaps = (block: Busy, from: number, to: number) => block.from < to && block.to > from

export function isRoomFree(room: DayRoom, blocks: Busy[], from: number, to: number, nowMin: number) {
  return room.available && from < to && from >= Math.max(toMin(room.opens_at), nowMin) && to <= toMin(room.closes_at)
    && !blocks.some(block => overlaps(block, from, to))
}

/** Busy minutes per room, clamped to the given day. */
export function busyFor(data: RoomDay | undefined, date: string) {
  const m = new Map<string, Busy[]>()
  for (const b of data?.blocks ?? []) {
    const from = manilaDate(b.starts) < date ? 0 : toMin(manilaTime(b.starts))
    // A walk-in may end between minutes. The next full minute is the first bookable start.
    const partialMinute = Date.parse(b.ends) % 60_000 !== 0
    const to = manilaDate(b.ends) > date ? 24 * 60 : toMin(manilaTime(b.ends)) + Number(partialMinute)
    m.set(b.room_id, [...(m.get(b.room_id) ?? []), { ...b, from, to }])
  }
  return m
}

/** Free gaps of at least one step inside opening hours, starting no earlier than the next step after now. */
export function freeGaps(r: DayRoom, blocks: Busy[], nowMin: number) {
  if (!r.available) return []
  let t = Math.max(toMin(r.opens_at), Math.ceil(nowMin / STEP) * STEP)
  const end = toMin(r.closes_at), gaps: { from: number; to: number }[] = []
  for (const b of [...blocks].sort((a, c) => a.from - c.from)) {
    if (b.from - t >= STEP) gaps.push({ from: t, to: Math.min(b.from, end) })
    t = Math.max(t, b.to)
  }
  if (end - t >= STEP) gaps.push({ from: t, to: end })
  return gaps.filter((g) => g.to - g.from >= STEP)
}

/** Share of a room's opening hours that is booked on one day, 0 to 100. */
export function bookedPct(r: DayRoom, blocks: Busy[]) {
  const open = toMin(r.opens_at), close = toMin(r.closes_at)
  const used = blocks.reduce((s, b) => s + Math.max(0, Math.min(b.to, close) - Math.max(b.from, open)), 0)
  return close > open ? Math.min(100, Math.round((used / (close - open)) * 100)) : 0
}
