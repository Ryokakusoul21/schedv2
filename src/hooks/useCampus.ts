import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'

/** Signed links for many building photos in ONE request (private storage; the links expire after five minutes). */
export function useBuildingPhotoUrls(paths: (string | null)[]) {
  const wanted = [...new Set(paths.filter((p): p is string => !!p))].sort()
  return useQuery({
    queryKey: ['building-photos', wanted.join('|')], enabled: wanted.length > 0, staleTime: 4 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from('building-photos').createSignedUrls(wanted, 300)
      if (error) throw error
      return new Map((data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path as string, d.signedUrl]))
    },
  })
}

/** After any campus write, everything that shows buildings, floors, rooms or availability should reload. */
export function useRefreshCampus() {
  const qc = useQueryClient()
  return () => { for (const k of ['buildings', 'floors', 'rooms', 'room-utilization', 'rooms-now', 'room-day', 'building-photos', 'registrar-dash', 'equipment-options', 'busy']) qc.invalidateQueries({ queryKey: [k] }) }
}

/** Database messages (constraint names) -> sentences a registrar can act on. */
export function campusError(e: unknown): string {
  const m = String((e as { message?: string })?.message ?? e ?? '')
  if (/rooms_code_key/.test(m)) return 'That room number is already used by another room.'
  if (/buildings_code_uq|buildings_code_key/.test(m)) return 'That building code is already used.'
  if (/buildings_name_key/.test(m)) return 'A building with that name already exists.'
  if (/buildings_code_ok/.test(m)) return 'The building code may use only capital letters, numbers and dashes (up to 12).'
  if (/buildings_hours_ok/.test(m)) return 'The closing time must be after the opening time.'
  if (/floors_building_id_name_key/.test(m)) return 'That building already has a floor with this name.'
  if (/floors_building_id_level_key/.test(m)) return 'That building already has a floor at this level.'
  if (/foreign key constraint/.test(m) && /floor/.test(m)) return 'This floor still has rooms. Move or archive them first.'
  if (/rooms_codes_upper/.test(m)) return 'Room numbers use capital letters, numbers and dashes only.'
  if (/different building/.test(m)) return 'That floor belongs to a different building.'
  if (/row-level security|permission denied/i.test(m)) return 'Only the registrar can change this.'
  return m || 'Something went wrong. Please try again.'
}
