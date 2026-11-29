// Shared by the credential Edge Functions. Authorisation is decided from the DATABASE, never from anything the client sent.
import type { SupabaseClient } from '@supabase/supabase-js'

/** The caller's access token from the Authorization header ("Bearer <jwt>"). */
export const bearerOf = (req: Request) => (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')

/** True only for an ACTIVE admin who has already replaced any temporary password (the same rule has_role() applies). */
export async function isActiveAdmin(service: SupabaseClient, userId: string): Promise<boolean> {
  const { data } = await service.from('profiles').select('roles,active,must_change_password').eq('id', userId).maybeSingle()
  return !!data && data.active === true && data.must_change_password !== true && Array.isArray(data.roles) && data.roles.includes('admin')
}

/** Our own database messages are written for people ("forbidden: ...", "cannot remove the last admin"); drop the machine prefix. */
export const plain = (message: string) => message.replace(/^(forbidden|conflict): /, '')
