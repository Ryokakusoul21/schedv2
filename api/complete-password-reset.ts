import { handleCheckToken, handleCompleteReset } from '../supabase/functions/_shared/passwordReset.ts'
import { passwordChangedEmail } from '../supabase/functions/_shared/templates.ts'
import { json, lookupToken, serviceClient } from './_lib/passwordLinks.ts'
import { gmailMailer } from './_lib/gmail.ts'

/** Public: `check` confirms a link is still good; otherwise the new password is saved and the link is used up. */
export async function POST(request: Request) {
  const service = serviceClient()
  if (!service) return json(503, { code: 'server_error', error: 'Password reset is not available right now.' })
  const body = await request.json().catch(() => null) as { action?: string } | null
  const lookup = (hash: string) => lookupToken(service, hash)
  if (body?.action === 'check') {
    const out = await handleCheckToken(body, { lookup })
    return json(out.status, out.body)
  }
  const out = await handleCompleteReset(body, {
    lookup,
    consume: async (hash) => {
      const { data, error } = await service.from('password_reset_tokens').update({ used_at: new Date().toISOString() })
        .eq('token_hash', hash).is('used_at', null).gt('expires_at', new Date().toISOString()).select('id')
      if (error) throw new Error(error.message)
      return (data?.length ?? 0) === 1
    },
    release: async (hash) => { await service.from('password_reset_tokens').update({ used_at: null }).eq('token_hash', hash) },
    setPassword: async (id, password) => { const { error } = await service.auth.admin.updateUserById(id, { password }); if (error) throw error },
    clearMustChange: async (id) => { const { error } = await service.from('profiles').update({ must_change_password: false }).eq('id', id); if (error) throw error },
    revokeSessions: async (id) => { const { error } = await service.rpc('revoke_user_sessions', { p_user: id }); if (error) throw error },
    logEvent: async (id) => { await service.from('audit_log').insert({ actor_id: id, action: 'password_reset_completed', entity: 'profile', entity_id: id, detail: {} }) },
    notifyChanged: async (id) => {
      const { data } = await service.from('profiles').select('full_name,email').eq('id', id).single()
      if (data) await gmailMailer()(data.email, passwordChangedEmail((key) => process.env[key], { name: data.full_name ?? '' }))
    },
  })
  return json(out.status, out.body)
}
