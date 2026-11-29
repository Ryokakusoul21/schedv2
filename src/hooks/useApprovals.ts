import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'

export interface ApprovalRow {
  id: string
  respond_by: string
  bookings: {
    id: string; created_at: string; title: string; time_range: string; status: string; series_id: string | null
    rooms: { name: string }; profiles: { full_name: string }
  }
}

/** Same RLS-protected queue for the dashboard preview and the decision screen. */
export function useApprovals() {
  return useQuery({
    queryKey: ['approvals'],
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('approval_requests')
        .select('id,respond_by,bookings(id,created_at,title,time_range,status,series_id,rooms(name),profiles!user_id(full_name))')
        .is('decision', null).order('respond_by')
      if (error) throw error
      // Provisional walk-ins are reviewed separately on the Approvals screen.
      const rows = (data as unknown as ApprovalRow[]).filter(r => r.bookings?.status === 'pending')
      const seen = new Set<string>()
      return rows.flatMap(r => {
        const sid = r.bookings.series_id
        if (!sid) return [{ ...r, count: 1 }]
        if (seen.has(sid)) return []
        seen.add(sid)
        return [{ ...r, count: rows.filter(x => x.bookings.series_id === sid).length }]
      })
    },
  })
}
