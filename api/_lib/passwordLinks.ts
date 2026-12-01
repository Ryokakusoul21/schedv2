import { createClient } from '@supabase/supabase-js'
import type { IssueDeps, LookupRow } from '../../supabase/functions/_shared/passwordReset.ts'
import { resetLinkEmail } from '../../supabase/functions/_shared/templates.ts'
import { gmailMailer } from './gmail.ts'

export const json = (status: number, body: Record<string, unknown>) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export function supabaseConfig() {
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL
  const anon = process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY
  return { url, anon, serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY }
}

/** The service client, or null when the server is not configured. */
export function serviceClient() {
  const { url, serviceKey } = supabaseConfig()
  return url && serviceKey ? createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } }) : null
}
export type Service = NonNullable<ReturnType<typeof serviceClient>>

const fail = (error: { message: string } | null) => { if (error) throw new Error(error.message) }

/** Storage and mail for new links. */
export function issueDeps(service: Service): IssueDeps {
  return {
    recentCount: async (profileId) => {
      const since = new Date(Date.now() - 3_600_000).toISOString()
      const { count, error } = await service.from('password_reset_tokens').select('id', { count: 'exact', head: true }).eq('profile_id', profileId).gte('created_at', since)
      fail(error)
      return count ?? 0
    },
    invalidateOld: async (profileId) => {
      const { error } = await service.from('password_reset_tokens').update({ used_at: new Date().toISOString() }).eq('profile_id', profileId).is('used_at', null)
      fail(error)
    },
    store: async (row) => {
      const { error } = await service.from('password_reset_tokens').insert({ profile_id: row.profileId, token_hash: row.hash, kind: row.kind, expires_at: row.expiresAt.toISOString() })
      fail(error)
    },
    send: async (to, token, kind, ttl) => {
      const mail = resetLinkEmail((key) => process.env[key], to, token, kind, ttl)
      await gmailMailer()(to.email, mail)
    },
  }
}

export async function lookupToken(service: Service, hash: string): Promise<LookupRow | null> {
  const { data, error } = await service.from('password_reset_tokens').select('profile_id,expires_at,used_at,profiles(email,active)').eq('token_hash', hash).maybeSingle()
  fail(error)
  const profile = data?.profiles as unknown as { email: string; active: boolean } | null
  if (!data || !profile) return null
  return { profileId: data.profile_id, email: profile.email, expiresAt: new Date(data.expires_at), usedAt: data.used_at ? new Date(data.used_at) : null, active: profile.active }
}
