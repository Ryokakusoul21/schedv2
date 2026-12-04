import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import type { Booking, FacultyDash, NextClass, RoomNow } from '../lib/types'

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new Error(error.message)
  return data as T
}

export const useFacultyDash = () => useQuery({ queryKey: ['faculty-dash'], queryFn: () => rpc<FacultyDash>('faculty_dashboard'), refetchInterval: 60_000 })
export const useNextClass = (scope: 'department' | 'faculty', enabled = true) => useQuery({ queryKey: ['next-class', scope], enabled, queryFn: () => rpc<NextClass | null>('my_next_class', { p_scope: scope }), refetchInterval: 60_000 })
export const useRoomsNow = (enabled = true) => useQuery({ queryKey: ['rooms-now'], enabled, queryFn: () => rpc<RoomNow[]>('room_status_now'), refetchInterval: 30_000 })

export function useBookingLocation(bookingId?: string) {
  return useQuery({
    queryKey: ['booking-location', bookingId], enabled: !!bookingId,
    queryFn: async () => {
      const { data, error } = await supabase.from('bookings').select('rooms(floor,buildings(name))').eq('id', bookingId!).maybeSingle()
      if (error) throw error
      return (data as unknown as { rooms: { floor: number; buildings: { name: string } | null } | null } | null)?.rooms ?? null
    },
  })
}

export function useLatestFlaggedPhoto(enabled: boolean) {
  const { profile } = useAuth()
  return useQuery({
    queryKey: ['latest-photo', profile?.id], enabled: enabled && !!profile,
    queryFn: async () => {
      const { data, error } = await supabase.from('room_photos')
        .select('booking_id,rooms(name),human_result,ai_result').eq('user_id', profile!.id)
        .order('taken_at', { ascending: false }).limit(1).maybeSingle()
      if (error) throw error
      if ((data?.human_result ?? data?.ai_result) !== 'needs_attention') return null
      return data as unknown as { booking_id: string; rooms: { name: string } | null }
    },
  })
}

export function useMyBookings(olderBookingId?: string | null) {
  const { profile } = useAuth()
  const uid = profile?.id
  return useQuery({
    queryKey: ['my-bookings', uid, olderBookingId ?? null], enabled: !!uid,
    queryFn: async () => {
      // "Mine" is filtered explicitly. The database already hides other people's bookings, but a Head of Department may legitimately see
      // bookings in their own rooms, and those must not appear under My Bookings.
      const mine = () => supabase.from('bookings')
        .select('id,room_id,title,status,kind,series_id,checked_in_at,time_range,needs_approval,rooms(name)').or(`and(user_id.eq.${uid},kind.neq.class),instructor_id.eq.${uid}`)
      const { data, error } = await mine().order('time_range', { ascending: false }).limit(100)
      if (error) throw error
      const bookings = data as unknown as Booking[]
      if (olderBookingId && !bookings.some(b => b.id === olderBookingId)) {
        const older = await mine().eq('id', olderBookingId).maybeSingle()
        if (older.error) throw older.error
        if (older.data) bookings.push(older.data as unknown as Booking)
      }
      return bookings
    },
  })
}

export const useNotifications = () => useQuery({
  queryKey: ['notifications'],
  queryFn: async () => {
    const { data, error } = await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(50)
    if (error) throw error
    return data as { id: string; type: string; title: string; body: string | null; payload: { booking_id?: string }; read_at: string | null; created_at: string }[]
  },
})

export function useDecide() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (a: { booking: string; approve: boolean; note?: string }) => rpc('decide_booking', { p_booking: a.booking, p_approve: a.approve, p_note: a.note ?? null }),
    onSuccess: () => qc.invalidateQueries(),
  })
}
