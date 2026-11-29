import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const configured = Boolean(url && key)
// Anon key only; every table is protected by RLS and writes go through RPC / Edge Functions.
export const supabase = createClient(url ?? 'http://localhost:54321', key ?? 'missing', {
  auth: { detectSessionInUrl: false },
})
