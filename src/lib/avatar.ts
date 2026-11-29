import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from './supabase'
import { toJpeg } from './image'
import { useAuth } from './auth'

/** Signed URL for the signed-in user's profile picture, or null. */
export function useAvatarUrl() {
  const path = useAuth().profile?.avatar_path ?? null
  return useQuery({
    queryKey: ['avatar-url', path], enabled: !!path, staleTime: 50 * 60_000,
    queryFn: async () => { const { data, error } = await supabase.storage.from('avatars').createSignedUrl(path!, 3600); if (error) throw error; return data.signedUrl },
  }).data ?? null
}

/** Upload (file or camera blob) and remove; old files are cleaned up after the new path is saved. */
export function useAvatarActions() {
  const { profile } = useAuth()
  const qc = useQueryClient()
  const old = profile?.avatar_path ?? null
  const done = () => qc.invalidateQueries({ queryKey: ['profile'] })
  const upload = useMutation({
    mutationFn: async (file: File | Blob) => {
      const path = `${profile!.id}/${Date.now()}.jpg`
      const jpeg = await toJpeg(file instanceof File ? file : new File([file], 'photo.jpg', { type: 'image/jpeg' }), 512, 0.85)
      const up = await supabase.storage.from('avatars').upload(path, jpeg, { contentType: 'image/jpeg' })
      if (up.error) throw up.error
      const { error } = await supabase.rpc('set_avatar', { p_path: path })
      if (error) { await supabase.storage.from('avatars').remove([path]); throw error }
      if (old) await supabase.storage.from('avatars').remove([old])
    },
    onSuccess: done,
  })
  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('set_avatar', { p_path: null })
      if (error) throw error
      if (old) await supabase.storage.from('avatars').remove([old])
    },
    onSuccess: done,
  })
  return { upload, remove }
}
