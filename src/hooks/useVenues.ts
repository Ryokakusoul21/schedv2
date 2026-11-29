import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'

export const detailLabels = {
  location: 'Location and access', capacity: 'Capacity', dimensions: 'Dimensions',
  equipment: 'Equipment', setup: 'Setup and use', combined_note: 'When to reserve both',
}
export type DetailKey = keyof typeof detailLabels
export const detailKeys = Object.keys(detailLabels) as DetailKey[]
export const statuses = ['Operational', 'Under maintenance', 'Closed'] as const
export type Venue = Record<DetailKey, string> & {
  id: string; campus: string; kind: 'Court' | 'Stage'; status: typeof statuses[number]; photo: string | null
}
export function useVenues() {
  return useQuery({
    queryKey: ['venues'],
    queryFn: async () => {
      const { data, error } = await supabase.from('venues').select('*').order('kind')
      if (error) throw new Error(error.message)
      return data as Venue[]
    },
  })
}
export function useVenueDay(campus: string, date: string) {
  return useQuery({
    queryKey: ['venue-day', campus, date], enabled: Boolean(campus && date), refetchInterval: 30000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('venue_day', { p_campus: campus, p_date: date })
      if (error) throw new Error(error.message)
      return data as { venue: string; starts_at: string; ends_at: string }[]
    },
  })
}
