import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { callFunction } from '../lib/functions'

type Result = 'clean' | 'needs_attention' | 'unclear'

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new Error(error.message)
  return data as T
}

export const photoEligibility = (booking: string) =>
  rpc<{ room_id: string; room_name: string; reference_path: string | null }>('photo_eligibility', { p_booking: booking })

export function useSubmitPhoto() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (a: { booking: string; image: string }) =>
      callFunction<{ photo_id: string; result: Result; message: string }>('submit-photo', { booking_id: a.booking, image: a.image }),
    onSuccess: () => qc.invalidateQueries(),
  })
}

export interface MyPhoto { id: string; booking_id: string; ai_result: Result | null; human_result: Result | null; contested: boolean; ai_notes: string | null }
export function useMyPhotos() {
  const { profile } = useAuth()
  const uid = profile?.id
  return useQuery({
    queryKey: ['my-photos', uid], enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase.from('room_photos').select('id,booking_id,ai_result,human_result,contested,ai_notes').eq('user_id', uid!)
      if (error) throw error
      return data as MyPhoto[]
    },
  })
}

/** The result a person should see: a human decision wins over the AI. */
export const finalResult = (p: Pick<MyPhoto, 'ai_result' | 'human_result'>): Result | null => p.human_result ?? p.ai_result

export function useContestPhoto() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (a: { photo: string; reason: string }) => rpc<void>('contest_photo', { p_photo: a.photo, p_reason: a.reason }),
    onSuccess: () => qc.invalidateQueries(),
  })
}

export interface ReviewRow {
  id: string
  storage_path: string
  taken_at: string
  ai_result: Result | null
  human_result: Result | null
  ai_notes: string | null
  contested: boolean
  contest_reason: string | null
  reviewed_at: string | null
  rooms: { name: string; reference_photo_path: string | null }
  profiles: { full_name: string }
}

/** Photos waiting for a person. Row-level security already limits these to rooms this user reviews. */
export const useReviewQueue = () =>
  useQuery({
    queryKey: ['photo-queue'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('room_photos')
        .select('id,storage_path,taken_at,ai_result,human_result,ai_notes,contested,contest_reason,reviewed_at,rooms(name,reference_photo_path),profiles!user_id(full_name)')
        .is('reviewed_at', null)
        .order('taken_at', { ascending: false })
        .limit(100)
      if (error) throw error
      const rows = data as unknown as ReviewRow[]
      return rows
        .filter((r) => r.contested || r.ai_result === 'needs_attention' || r.ai_result === 'unclear')
        .sort((a, b) => Number(b.contested) - Number(a.contested))
    },
  })

export function useReviewPhoto() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (a: { photo: string; result: 'clean' | 'needs_attention'; note?: string }) =>
      rpc<void>('review_photo', { p_photo: a.photo, p_result: a.result, p_note: a.note ?? null }),
    onSuccess: () => qc.invalidateQueries(),
  })
}

/** Short-lived link to a stored image the database policy lets this user read. */
export const useSignedUrl = (bucket: 'room-photos' | 'room-reference' | 'floor-plans', path: string | null | undefined) =>
  useQuery({
    queryKey: ['signed', bucket, path], enabled: !!path, staleTime: 50 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path!, 3600)
      if (error) throw error
      return data.signedUrl
    },
  })

/** Downscale a camera frame to a JPEG (max side 1280) and return it as base64 without the data: prefix. */
export async function canvasToJpegBase64(canvas: HTMLCanvasElement, maxSide = 1280): Promise<string> {
  const scale = Math.min(1, maxSide / Math.max(canvas.width, canvas.height))
  const out = document.createElement('canvas')
  out.width = Math.round(canvas.width * scale)
  out.height = Math.round(canvas.height * scale)
  out.getContext('2d')!.drawImage(canvas, 0, 0, out.width, out.height)
  const blob = await new Promise<Blob | null>((res) => out.toBlob(res, 'image/jpeg', 0.8))
  if (!blob) throw new Error('Could not capture the photo.')
  const buf = new Uint8Array(await blob.arrayBuffer())
  let bin = ''
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000))
  return btoa(bin)
}
