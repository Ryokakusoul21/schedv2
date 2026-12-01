import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase, configured } from './supabase'
import type { Profile, Role } from './types'

/** `profileError` is set when the profile could not be READ (as opposed to the database answering that there is no such row). */
interface AuthState { profile: Profile | null; loading: boolean; has: (r: Role) => boolean; signedIn: boolean; passwordRecovery: boolean; profileError: { message: string; code?: string } | null; retryProfile: () => void }
const Ctx = createContext<AuthState>({ profile: null, loading: true, has: () => false, signedIn: false, passwordRecovery: false, profileError: null, retryProfile: () => {} })
export const useAuth = () => useContext(Ctx)

/** Follows the Supabase session. (Sign-in is pages/SignIn.tsx; accounts are created by an administrator.) */
export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [uid, setUid] = useState<string | null | undefined>(undefined)
  const [passwordRecovery, setPasswordRecovery] = useState(() => window.location.hash.includes('type=recovery'))
  const last = useRef<string | null | undefined>(undefined)
  // When the signed-in person changes (or signs out), drop everything cached so the next person never sees the previous one's data.
  const apply = (next: string | null) => { if (last.current && last.current !== next) qc.clear(); last.current = next; setUid(next) }
  useEffect(() => {
    if (!configured) { setUid(null); return }
    supabase.auth.getSession().then(({ data }) => apply(data.session?.user.id ?? null))
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true)
      if (event === 'SIGNED_OUT') setPasswordRecovery(false)
      apply(s?.user.id ?? null)
    })
    return () => data.subscription.unsubscribe()
  }, [])
  const { data: profile, isLoading, error: profileError, refetch } = useQuery({
    queryKey: ['profile', uid], enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('id,full_name,department_id,roles,active,email_notifications,must_change_password,avatar_path').eq('id', uid!).single()
      if (error) throw error
      return data as Profile
    },
  })
  const loading = uid === undefined || (!!uid && isLoading)
  const has = (r: Role) => !!profile?.roles.includes(r)
  return <Ctx.Provider value={{ profile: profile ?? null, loading, has, signedIn: !!uid, passwordRecovery, profileError: (profileError as { message: string; code?: string } | null) ?? null, retryProfile: () => void refetch() }}>{children}</Ctx.Provider>
}
