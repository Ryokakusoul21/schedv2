// Best-effort "password changed" email. A security notice, so the notification opt-out does not apply. Never throws.
import { sendPasswordChanged } from './mail.ts'

type Db = { from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { maybeSingle: () => PromiseLike<{ data: { full_name: string | null } | null }> } } } }

export async function notifyChanged(db: Db, env: (k: string) => string | undefined, user: { id: string; email: string }): Promise<void> {
  try {
    const { data } = await db.from('profiles').select('full_name').eq('id', user.id).maybeSingle()
    await sendPasswordChanged(env, { email: user.email, name: data?.full_name ?? '' })
  } catch (e) {
    console.error('[mail] password notice failed', (e as Error).name)
  }
}
