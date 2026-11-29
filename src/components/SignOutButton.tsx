import { supabase } from '../lib/supabase'

/** Ends this session. (The query cache is cleared by AuthProvider, so the next person never sees the previous person's data.) */
export function SignOutButton({ className = '' }: { className?: string }) {
  return (
    <button onClick={() => void supabase.auth.signOut()} className={`press min-h-10 rounded-lg border border-line px-3 text-xs font-semibold text-ink-soft hover:bg-surface-muted ${className}`}>
      Sign out
    </button>
  )
}
