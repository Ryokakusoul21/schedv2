import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new Error(error.message)
  return data as T
}

export interface FoundRoom {
  room_id: string; name: string; building_id: string; building: string; capacity: number; floor: number
  equipment: string[]; room_type: string; instant: boolean; score: number; reasons: string[]
}
export interface FindResult {
  results: FoundRoom[]
  suggestion_id?: string
  relaxed_building: boolean
  alternative_times: { start: string; end: string; top_room: FoundRoom }[]
}
export interface FindArgs { previous?: string; start: string; end: string; capacity?: number; equipment: string[]; accessible: boolean; building?: string; roomType?: string }

/** Availability and ranking are decided by the database; this only sends the criteria. */
export const useFindRooms = (assistant = false) =>
  useMutation({
    mutationFn: (a: FindArgs) =>
      rpc<FindResult>(assistant ? 'assistant_find_rooms' : 'find_rooms', { ...(assistant ? { p_previous: a.previous ?? null } : {}), p_start: a.start, p_end: a.end, p_capacity: a.capacity ?? null, p_equipment: a.equipment, p_accessible: a.accessible, p_building: a.building ?? null, p_room_type: a.roomType ?? null }),
  })

export interface BookArgs {
  suggestionId?: string
  room: string; start: string; end: string; title: string; attendees?: number
  repeat: 'none' | 'daily' | 'weekly'; until?: string; skipConflicts: boolean
  source?: 'form' | 'nlp' // which path created it (recorded in the audit trail)
}
export interface SeriesResult { series_id: string; booked: number; first_booking_id: string; skipped: { date: string; reason: 'conflict' }[] }

export function useBook() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (a: BookArgs): Promise<{ status: string } | SeriesResult> => {
      if (a.suggestionId) return rpc('book_suggestion', { p_id: a.suggestionId, p_room: a.room, p_start: a.start,
        p_end: a.end, p_title: a.title, p_attendees: a.attendees ?? null, p_repeat: a.repeat,
        p_until: a.until ?? null, p_skip: a.skipConflicts })
      if (a.repeat === 'none') {
        const booking = await rpc<{ status: string } | { status: string }[]>('book_room', { p_room: a.room, p_start: a.start, p_end: a.end, p_title: a.title, p_source: a.source ?? 'form', p_attendees: a.attendees ?? null })
        return Array.isArray(booking) ? booking[0] : booking
      }
      return rpc<SeriesResult>('book_recurring', {
        p_room: a.room, p_start: a.start, p_end: a.end, p_title: a.title, p_pattern: a.repeat, p_until: a.until,
        p_attendees: a.attendees ?? null, p_skip_conflicts: a.skipConflicts, p_source: a.source ?? 'form',
      })
    },
    onSuccess: () => { qc.invalidateQueries() },
  })
}

export function useCancelBooking() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (a: { id: string; series: boolean }) => rpc<number>('cancel_booking', { p_booking: a.id, p_series: a.series }),
    onSuccess: () => qc.invalidateQueries(),
  })
}

export interface WaitRow { id: string; room_id: string | null; time_range: string; notified_at: string | null; rooms: { name: string } | null }
export const useMyWaitlist = () =>
  useQuery({
    queryKey: ['waitlist'],
    queryFn: async () => {
      const { data, error } = await supabase.from('waitlist').select('id,room_id,time_range,notified_at,rooms(name)').order('created_at', { ascending: false })
      if (error) throw error
      return (data as unknown as WaitRow[])
    },
  })
export function useJoinWaitlist() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (a: { room?: string; start: string; end: string }) => rpc('join_waitlist', { p_room: a.room ?? null, p_start: a.start, p_end: a.end }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['waitlist'] }),
  })
}
export function useLeaveWaitlist() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: (id: string) => rpc('leave_waitlist', { p_id: id }), onSuccess: () => qc.invalidateQueries({ queryKey: ['waitlist'] }) })
}

/** Distinct equipment across all rooms, for the filter chips. */
export const useEquipmentOptions = () =>
  useQuery({
    queryKey: ['equipment-options'], staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('rooms').select('equipment').eq('active', true)
      if (error) throw error
      return [...new Set((data as { equipment: string[] }[]).flatMap((r) => r.equipment))].sort()
    },
  })
