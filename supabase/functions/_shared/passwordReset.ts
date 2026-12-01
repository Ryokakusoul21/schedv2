// Password links: request, check and complete. Framework-free; every dependency is injected so each refusal can be tested.
// Only the SHA-256 of a token is stored. A token works once, and only before it expires.
import { z } from 'zod'
import { validateNewPassword } from './password.ts'

export interface Reply { status: number; body: Record<string, unknown> }
const reply = (status: number, body: Record<string, unknown>): Reply => ({ status, body })

export const RESET_TTL_MINUTES = 30
export const SETUP_TTL_MINUTES = 24 * 60
export const MAX_LINKS_PER_HOUR = 5
export type LinkKind = 'reset' | 'setup'
export const ttlFor = (kind: LinkKind) => (kind === 'setup' ? SETUP_TTL_MINUTES : RESET_TTL_MINUTES)

const GONE = reply(410, { code: 'invalid_link', error: 'This link has expired or was already used. Request a new one.' })
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** 32 random bytes as base64url. */
export function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export interface IssueDeps {
  recentCount(profileId: string): Promise<number>
  /** Marks every unused link for the person as used, so only the newest one works. */
  invalidateOld(profileId: string): Promise<void>
  store(row: { profileId: string; hash: string; kind: LinkKind; expiresAt: Date }): Promise<void>
  send(to: { email: string; name: string }, token: string, kind: LinkKind, ttlMinutes: number): Promise<void>
  now?: () => Date
}
export type Target = { id: string; full_name: string; email: string }

/** Creates a link and emails it. Returns false when the person is over the hourly limit. */
export async function issueLink(target: Target, kind: LinkKind, d: IssueDeps): Promise<boolean> {
  if ((await d.recentCount(target.id)) >= MAX_LINKS_PER_HOUR) return false
  await d.invalidateOld(target.id)
  const token = newToken(), ttl = ttlFor(kind)
  await d.store({ profileId: target.id, hash: await hashToken(token), kind, expiresAt: new Date((d.now?.() ?? new Date()).getTime() + ttl * 60_000) })
  await d.send({ email: target.email, name: target.full_name }, token, kind, ttl)
  return true
}

// ---------------- someone asks for a link for their own account ----------------
export interface RequestDeps extends IssueDeps {
  findActive(email: string): Promise<Target | null>
  /** Failures are logged by the caller; they never reach the person (that would reveal which emails have accounts). */
  onError?(e: unknown): void
}

export async function handleRequestReset(body: unknown, d: RequestDeps): Promise<Reply> {
  const b = z.object({ email: z.string().max(200) }).safeParse(body)
  const email = b.success ? b.data.email.trim().toLowerCase() : ''
  if (!EMAIL.test(email)) return reply(400, { code: 'bad_request', error: 'Enter a valid email address.' })
  try {
    const target = await d.findActive(email)
    if (target) await issueLink(target, 'reset', d)
  } catch (e) { d.onError?.(e) }
  return reply(200, { ok: true }) // the same answer whether or not the account exists
}

// ---------------- the link is opened ----------------
export interface LookupRow { profileId: string; email: string; expiresAt: Date; usedAt: Date | null; active: boolean }
export interface TokenDeps { lookup(hash: string): Promise<LookupRow | null>; now?: () => Date }

async function validRow(token: unknown, d: TokenDeps): Promise<{ hash: string; row: LookupRow } | null> {
  if (typeof token !== 'string' || token.length < 20 || token.length > 200) return null
  const hash = await hashToken(token)
  const row = await d.lookup(hash)
  if (!row || row.usedAt || !row.active || row.expiresAt.getTime() <= (d.now?.() ?? new Date()).getTime()) return null
  return { hash, row }
}

export async function handleCheckToken(body: unknown, d: TokenDeps): Promise<Reply> {
  const v = await validRow((body as { token?: unknown } | null)?.token, d)
  return v ? reply(200, { ok: true, email: v.row.email }) : GONE
}

// ---------------- the new password is submitted ----------------
export interface CompleteDeps extends TokenDeps {
  /** Atomically marks the link used; false when someone else used it first. */
  consume(hash: string): Promise<boolean>
  release(hash: string): Promise<void>
  setPassword(profileId: string, password: string): Promise<void>
  clearMustChange(profileId: string): Promise<void>
  revokeSessions(profileId: string): Promise<void>
  logEvent(profileId: string): Promise<void>
  notifyChanged(profileId: string): Promise<void>
}

export async function handleCompleteReset(body: unknown, d: CompleteDeps): Promise<Reply> {
  const b = body as { token?: unknown; new_password?: unknown } | null
  if (typeof b?.new_password !== 'string' || !b.new_password) return reply(400, { code: 'bad_request', error: 'Enter your new password.' })
  const v = await validRow(b.token, d)
  if (!v) return GONE
  const why = validateNewPassword(b.new_password, { email: v.row.email })
  if (why) return reply(400, { code: 'weak_password', error: why }) // the link stays valid so they can try again
  if (!(await d.consume(v.hash))) return GONE
  try {
    await d.setPassword(v.row.profileId, b.new_password)
  } catch {
    await d.release(v.hash).catch(() => undefined)
    return reply(500, { code: 'server_error', error: 'We couldn’t update your password. Please try again.' })
  }
  try { await d.clearMustChange(v.row.profileId) } catch {
    return reply(500, { code: 'half_done', error: 'Your password was changed, but we could not finish. Please sign in and contact your administrator.' })
  }
  await d.revokeSessions(v.row.profileId).catch(() => undefined)
  await d.logEvent(v.row.profileId).catch(() => undefined)
  await d.notifyChanged(v.row.profileId).catch(() => undefined)
  return reply(200, { ok: true })
}
