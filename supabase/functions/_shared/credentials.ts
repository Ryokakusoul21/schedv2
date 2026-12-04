// Account handlers (create user, change password, activate/deactivate). Password resets live in passwordReset.ts.
// Framework-free: each handler takes its dependencies as arguments so every refusal path can be tested with fakes.
// Server-side only. Passwords are never stored by us and never logged. A temporary password is emailed to the person and
// never returned to the browser; it works for 24 hours and must be replaced at first sign-in.
import { z } from 'zod'
import { generateTempPassword, validateNewPassword } from './password.ts'

export interface Reply { status: number; body: Record<string, unknown> }
const reply = (status: number, body: Record<string, unknown>): Reply => ({ status, body })
const ROLES = ['admin', 'registrar', 'dept_head', 'faculty'] as const
const FORBIDDEN_ADMIN = reply(403, { code: 'forbidden', error: 'Only administrators can do this.' })

// ---------------- change my own password ----------------
const ChangeBody = z.object({ current_password: z.string().min(1).max(200), new_password: z.string().min(1).max(200) })

export interface ChangeDeps {
  user: { id: string; email: string }
  rateOk(): Promise<boolean>
  verifyPassword(email: string, password: string): Promise<boolean>
  /** True when the emailed temporary password is past its 24 hours. */
  tempExpired?(userId: string): Promise<boolean>
  setPassword(userId: string, password: string): Promise<void>
  clearMustChange(userId: string): Promise<void>
  logEvent(action: string): Promise<void>
}

export async function handleChangePassword(body: unknown, d: ChangeDeps): Promise<Reply> {
  const b = ChangeBody.safeParse(body)
  if (!b.success) return reply(400, { code: 'bad_request', error: 'Enter your current and new password.' })
  if (!(await d.rateOk())) return reply(429, { code: 'rate_limited', error: 'Too many attempts. Please wait a minute and try again.' })
  // Proving the current password stops a stolen session from silently taking over the account.
  if (!(await d.verifyPassword(d.user.email, b.data.current_password))) return reply(403, { code: 'wrong_current', error: 'Your current password is not correct.' })
  if (await d.tempExpired?.(d.user.id)) return reply(403, { code: 'temp_expired', error: 'This temporary password has expired. Ask the Super Administrator to send a new one.' })
  const why = validateNewPassword(b.data.new_password, { email: d.user.email, current: b.data.current_password })
  if (why) return reply(400, { code: 'weak_password', error: why })
  await d.setPassword(d.user.id, b.data.new_password)
  try { await d.clearMustChange(d.user.id) } catch {
    return reply(500, { code: 'half_done', error: 'Your password was changed, but we could not finish. Sign in again with your new password.' })
  }
  await d.logEvent('password_changed').catch(() => undefined)
  return reply(200, { ok: true })
}

// ---------------- admin: create a user with a temporary password ----------------
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const CreateBody = z.object({
  email: z.string().max(200),
  full_name: z.string().max(200),
  department_id: z.string().uuid().nullable().optional(),
  roles: z.array(z.enum(ROLES)).max(4),
})

export interface CreateDeps {
  callerIsAdmin(): Promise<boolean>
  createAuthUser(email: string, password: string): Promise<{ id: string } | { error: 'exists' | 'failed' }>
  insertProfile(row: { id: string; full_name: string; email: string; department_id: string | null; roles: string[]; must_change_password: true }): Promise<{ error?: string }>
  deleteAuthUser(id: string): Promise<void>
  tempPassword?: () => string
}

export async function handleCreateUser(body: unknown, d: CreateDeps): Promise<Reply> {
  if (!(await d.callerIsAdmin())) return FORBIDDEN_ADMIN
  const b = CreateBody.safeParse(body)
  const email = b.success ? b.data.email.trim().toLowerCase() : ''
  const name = b.success ? b.data.full_name.trim() : ''
  if (!b.success || !EMAIL.test(email) || name.length < 2 || name.length > 120) return reply(400, { code: 'bad_request', error: 'Enter a valid name, email and roles.' })
  if (b.data.roles.includes('dept_head')) return reply(400, { code: 'managed_role', error: 'The Registrar assigns the Head of Department role through department head or deputy assignments.' })
  const temp = (d.tempPassword ?? generateTempPassword)() // random and never shown: replaced by the emailed temporary password right after
  const created = await d.createAuthUser(email, temp)
  if ('error' in created) return reply(409, { code: created.error, error: created.error === 'exists' ? 'An account with that email already exists.' : 'Could not create the account.' })
  const roles = [...new Set(b.data.roles)]
  const ins = await d.insertProfile({ id: created.id, full_name: name, email, department_id: b.data.department_id ?? null, roles, must_change_password: true })
  if (ins.error) {
    await d.deleteAuthUser(created.id) // never leave a login without a profile behind
    return reply(409, { code: 'profile_failed', error: 'Could not set up the account.' })
  }
  return reply(200, { id: created.id })
}

// ---------------- admin: email a temporary password (new account or reset) ----------------
export const TEMP_PASSWORD_HOURS = 24
const TempBody = z.object({ profile_id: z.string().uuid() })

export interface TempDeps {
  caller: { id: string }
  callerIsAdmin(): Promise<boolean>
  findTarget(id: string): Promise<{ id: string; full_name: string; email: string } | null>
  setPassword(userId: string, password: string): Promise<void>
  /** Flags the account to change its password and records when the temporary one stops working. */
  markTemporary(userId: string, expiresAt: Date): Promise<void>
  revokeSessions(userId: string): Promise<void>
  send(to: { email: string; name: string }, password: string, hours: number): Promise<void>
  tempPassword?: () => string
  now?: () => Date
}

/** Sets a random temporary password and emails it. The password is never returned to the caller. */
export async function handleSendTempPassword(body: unknown, d: TempDeps): Promise<Reply & { sent?: boolean }> {
  if (!(await d.callerIsAdmin())) return FORBIDDEN_ADMIN
  const b = TempBody.safeParse(body)
  if (!b.success) return reply(400, { code: 'bad_request', error: 'Choose a user.' })
  if (b.data.profile_id === d.caller.id) return reply(400, { code: 'self', error: 'You can’t send a temporary password to your own account.' })
  const target = await d.findTarget(b.data.profile_id)
  if (!target) return reply(404, { code: 'not_found', error: 'That account is not active.' })
  const temp = (d.tempPassword ?? generateTempPassword)()
  await d.setPassword(target.id, temp)
  await d.markTemporary(target.id, new Date((d.now?.() ?? new Date()).getTime() + TEMP_PASSWORD_HOURS * 3_600_000))
  await d.revokeSessions(target.id).catch(() => undefined)
  try { await d.send({ email: target.email, name: target.full_name }, temp, TEMP_PASSWORD_HOURS) } catch (e) {
    return { ...reply(200, { emailed: false, email_status: 'declined', reason: (e as { code?: string }).code ?? 'mail_failed' }), sent: false }
  }
  return { ...reply(200, { emailed: true, email_status: 'pending', email: target.email }), sent: true }
}

// ---------------- admin: activate / deactivate (also blocks the login itself) ----------------
const ActiveBody = z.object({ user_id: z.string().uuid(), active: z.boolean() })

export interface ActiveDeps {
  caller: { id: string }
  callerIsAdmin(): Promise<boolean>
  /** Runs as the CALLER, so row-level security and the "last admin" guard apply and the audit log names the admin. */
  updateActiveAsCaller(userId: string, active: boolean): Promise<{ error?: string }>
  setBanned(userId: string, banned: boolean): Promise<{ error?: string }>
}

export async function handleSetActive(body: unknown, d: ActiveDeps): Promise<Reply> {
  if (!(await d.callerIsAdmin())) return FORBIDDEN_ADMIN
  const b = ActiveBody.safeParse(body)
  if (!b.success) return reply(400, { code: 'bad_request', error: 'Choose a user.' })
  if (b.data.user_id === d.caller.id && !b.data.active) return reply(400, { code: 'self', error: 'You can’t deactivate your own account.' })
  const upd = await d.updateActiveAsCaller(b.data.user_id, b.data.active)
  if (upd.error) return reply(409, { code: 'refused', error: upd.error })
  const ban = await d.setBanned(b.data.user_id, !b.data.active)
  if (ban.error) return reply(500, { code: 'ban_failed', error: b.data.active ? 'The account is active again but could not be unblocked. Try once more.' : 'The account was marked inactive, but its sign-in could not be blocked. Try once more.' })
  return reply(200, { ok: true })
}
