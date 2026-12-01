// Account credential handlers (create user, change password, admin reset, activate/deactivate).
// Framework-free: each handler takes its dependencies as arguments so every refusal path can be tested with fakes.
// Server-side only. Passwords are never stored by us and never logged; a temporary password appears ONLY in the response
// to the admin who requested it.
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
  const why = validateNewPassword(b.data.new_password, { email: d.user.email, current: b.data.current_password })
  if (why) return reply(400, { code: 'weak_password', error: why })
  await d.setPassword(d.user.id, b.data.new_password)
  try { await d.clearMustChange(d.user.id) } catch {
    return reply(500, { code: 'half_done', error: 'Your password was changed, but we could not finish. Sign in again with your new password.' })
  }
  await d.logEvent('password_changed').catch(() => undefined)
  return reply(200, { ok: true })
}

// ---------------- password reset from a verified Supabase recovery session ----------------
const RecoverBody = z.object({ new_password: z.string().min(1).max(200) })
export interface RecoverDeps {
  user: { id: string; email: string }
  rateOk(): Promise<boolean>
  setPassword(userId: string, password: string): Promise<void>
  clearMustChange(userId: string): Promise<void>
  logEvent(action: string): Promise<void>
}

export async function handleRecoverPassword(body: unknown, d: RecoverDeps): Promise<Reply> {
  const b = RecoverBody.safeParse(body)
  if (!b.success) return reply(400, { code: 'bad_request', error: 'Enter your new password.' })
  if (!(await d.rateOk())) return reply(429, { code: 'rate_limited', error: 'Too many attempts. Please wait a minute and try again.' })
  const why = validateNewPassword(b.data.new_password, { email: d.user.email })
  if (why) return reply(400, { code: 'weak_password', error: why })
  await d.setPassword(d.user.id, b.data.new_password)
  try { await d.clearMustChange(d.user.id) } catch {
    return reply(500, { code: 'half_done', error: 'Your password was changed, but we could not finish. Please sign in and contact your administrator.' })
  }
  await d.logEvent('password_recovered').catch(() => undefined)
  return reply(200, { ok: true })
}

// ---------------- admin: reset someone's password ----------------
const ResetBody = z.object({ user_id: z.string().uuid() })

export interface ResetDeps {
  caller: { id: string }
  callerIsAdmin(): Promise<boolean>
  getTarget(id: string): Promise<{ id: string; full_name: string } | null>
  setPassword(userId: string, password: string): Promise<void>
  setMustChange(userId: string, value: boolean): Promise<void>
  logEvent(action: string, targetId: string): Promise<void>
  tempPassword?: () => string
}

export async function handleResetPassword(body: unknown, d: ResetDeps): Promise<Reply> {
  if (!(await d.callerIsAdmin())) return FORBIDDEN_ADMIN
  const b = ResetBody.safeParse(body)
  if (!b.success) return reply(400, { code: 'bad_request', error: 'Choose a user.' })
  if (b.data.user_id === d.caller.id) return reply(400, { code: 'self', error: 'Use “Change password” for your own account.' })
  const target = await d.getTarget(b.data.user_id)
  if (!target) return reply(404, { code: 'not_found', error: 'That user does not exist.' })
  const temp = (d.tempPassword ?? generateTempPassword)()
  await d.setPassword(target.id, temp)
  await d.setMustChange(target.id, true) // they must choose their own password at next sign-in
  await d.logEvent('password_reset', target.id).catch(() => undefined)
  return reply(200, { temporary_password: temp, name: target.full_name })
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
  const temp = (d.tempPassword ?? generateTempPassword)()
  const created = await d.createAuthUser(email, temp)
  if ('error' in created) return reply(409, { code: created.error, error: created.error === 'exists' ? 'An account with that email already exists.' : 'Could not create the account.' })
  const roles = [...new Set(b.data.roles)]
  const ins = await d.insertProfile({ id: created.id, full_name: name, email, department_id: b.data.department_id ?? null, roles, must_change_password: true })
  if (ins.error) {
    await d.deleteAuthUser(created.id) // never leave a login without a profile behind
    return reply(409, { code: 'profile_failed', error: 'Could not set up the account.' })
  }
  return reply(200, { id: created.id, temporary_password: temp })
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
