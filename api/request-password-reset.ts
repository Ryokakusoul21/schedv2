import { handleRequestReset } from '../supabase/functions/_shared/passwordReset.ts'
import { issueDeps, json, serviceClient } from './_lib/passwordLinks.ts'
import { mailFailureReason } from './_lib/gmail.ts'

/** Public: asks for a reset link. The answer never reveals whether the email has an account. */
export async function POST(request: Request) {
  const service = serviceClient()
  if (!service) return json(503, { code: 'server_error', error: 'Password reset is not available right now.' })
  const body = await request.json().catch(() => null)
  const out = await handleRequestReset(body, {
    ...issueDeps(service),
    findActive: async (email) => {
      const { data } = await service.from('profiles').select('id,full_name,email').eq('email', email).eq('active', true).maybeSingle()
      return data
    },
    onError: (e) => console.error('[password-reset] request failed', mailFailureReason(e), (e as Error).message),
  })
  return json(out.status, out.body)
}
