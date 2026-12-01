// Tests for admin-issued credentials: password rules, temporary-password generator, and the four account handlers.
// No network and no Supabase: fakes record exactly what the handlers do. Run: node scripts/test-auth.mjs
import assert from 'node:assert/strict'
import * as P from '../supabase/functions/_shared/password.ts'
import * as C from '../supabase/functions/_shared/credentials.ts'

let pass = 0, fail = 0
const test = async (name, fn) => { try { await fn(); pass++; console.log('ok  ', name) } catch (e) { fail++; console.log('FAIL', name, '-', e.message.split('\n')[0]) } }
const UUID = '11111111-1111-4111-8111-111111111111', UUID2 = '22222222-2222-4222-8222-222222222222', ADMIN = '99999999-9999-4999-8999-999999999999'

// ============================ password rules ============================
await test('validateNewPassword accepts a good password', () => { assert.equal(P.validateNewPassword('river-Lamp-4821', { email: 'jane.cruz@school.edu' }), null) })
await test('validateNewPassword rejects: too short, too long, no digit, no letter', () => {
  const v = (p) => P.validateNewPassword(p, { email: 'a.b@school.edu' })
  assert.match(v('Short1a'), /at least 10/)
  assert.match(v('A1' + 'x'.repeat(80)), /at most 72/)
  assert.match(v('onlyletterspassphrase'), /letter and one number/)
  assert.match(v('1234567890123'), /letter and one number/)
  assert.match(v('é'.repeat(40) + '1a'), /at most 72/) // 72 BYTES, not characters
})
await test('validateNewPassword rejects the current password, the email name, common passwords and repetition', () => {
  assert.match(P.validateNewPassword('Samepass-1234', { email: 'a@b.co', current: 'Samepass-1234' }), /different/)
  assert.match(P.validateNewPassword('jcruz-Lamp-4821', { email: 'jcruz@school.edu' }), /email name/)
  for (const bad of ['Passw0rd!!!!', 'MyPassword123x', 'Granby2024!!', 'Qwerty12345', 'WELCOME-home-9']) assert.match(P.validateNewPassword(bad, { email: 'x@y.zz' }), /too easy/, bad)
  assert.match(P.validateNewPassword('a'.repeat(12), { email: 'x@y.zz' }), /letter and one number/)
})
await test('short email names do not block passwords (only 3+ character names are checked)', () => { assert.equal(P.validateNewPassword('river-Lamp-4821', { email: 'jo@school.edu' }), null) })

// ============================ temporary-password generator ============================
await test('generateTempPassword: right length, all four character classes, no look-alike characters', () => {
  for (let i = 0; i < 500; i++) {
    const p = P.generateTempPassword()
    assert.equal(p.length, 14)
    assert.ok(/[A-Z]/.test(p) && /[a-z]/.test(p) && /[0-9]/.test(p) && /[!@#$%&*?]/.test(p), p)
    assert.ok(!/[0O1lI]/.test(p), 'look-alike in ' + p)
  }
})
await test('generateTempPassword: uses the injected randomness and is not predictable from its position', () => {
  let n = 0; const p1 = P.generateTempPassword((max) => (n++ * 7) % max)
  n = 0; const p2 = P.generateTempPassword((max) => (n++ * 7) % max)
  assert.equal(p1, p2, 'same randomness must give the same result (deterministic under test)')
  n = 3; assert.notEqual(P.generateTempPassword((max) => (n++ * 5) % max), p1)
})
await test('generateTempPassword (real crypto): 2000 passwords, no duplicates, roughly uniform characters', () => {
  const seen = new Set(), counts = {}
  for (let i = 0; i < 2000; i++) { const p = P.generateTempPassword(); seen.add(p); for (const c of p) counts[c] = (counts[c] ?? 0) + 1 }
  assert.equal(seen.size, 2000)
  const vals = Object.values(counts), mean = vals.reduce((a, b) => a + b, 0) / vals.length
  assert.ok(Math.max(...vals) < mean * 1.6 && Math.min(...vals) > mean * 0.5, `skewed: min ${Math.min(...vals)} max ${Math.max(...vals)} mean ${mean | 0}`)
})
await test('secureRandomInt stays in range and covers it', () => {
  const seen = new Set(); for (let i = 0; i < 2000; i++) { const x = P.secureRandomInt(7); assert.ok(Number.isInteger(x) && x >= 0 && x < 7); seen.add(x) }
  assert.equal(seen.size, 7)
})
await test('a temporary password is itself acceptable to the rules about length and classes', () => {
  for (let i = 0; i < 200; i++) { const r = P.validateNewPassword(P.generateTempPassword(), { email: 'zz@zz.zz' }); assert.ok(r === null || /easy to guess/.test(r), r) }
})

// ============================ change my own password ============================
const changeDeps = (over = {}) => {
  const calls = []
  return { calls, d: { user: { id: UUID, email: 'jane.cruz@school.edu' }, rateOk: async () => true, verifyPassword: async (_e, pw) => pw === 'Temp-Pass-9x!Q', setPassword: async (id, pw) => { calls.push(['set', id, pw]) },
    clearMustChange: async (id) => { calls.push(['clear', id]) }, logEvent: async (a) => { calls.push(['log', a]) }, ...over } }
}
const change = (cur, next, over) => { const x = changeDeps(over); return C.handleChangePassword({ current_password: cur, new_password: next }, x.d).then((r) => ({ r, calls: x.calls })) }

await test('change password: success sets the password, clears the flag, logs it, and returns ok', async () => {
  const { r, calls } = await change('Temp-Pass-9x!Q', 'river-Lamp-4821')
  assert.equal(r.status, 200); assert.deepEqual(calls, [['set', UUID, 'river-Lamp-4821'], ['clear', UUID], ['log', 'password_changed']])
})
await test('change password: a wrong current password is refused and nothing changes', async () => {
  const { r, calls } = await change('not-my-password', 'river-Lamp-4821'); assert.equal(r.status, 403); assert.equal(r.body.code, 'wrong_current'); assert.deepEqual(calls, [])
})
await test('change password: weak, same-as-current or email-based passwords are refused and nothing changes', async () => {
  for (const [next, re] of [['short1', /at least 10/], ['Temp-Pass-9x!Q', /different/], ['jane.cruz-9999-xx', /email name/], ['Passw0rd!!!!!', /easy to guess/]]) {
    const { r, calls } = await change('Temp-Pass-9x!Q', next); assert.equal(r.status, 400, next); assert.match(r.body.error, re); assert.deepEqual(calls, [])
  }
})
await test('change password: rate limited before anything is checked (no password guessing)', async () => {
  let verified = 0; const { r, calls } = await change('x', 'river-Lamp-4821', { rateOk: async () => false, verifyPassword: async () => { verified++; return true } })
  assert.equal(r.status, 429); assert.equal(verified, 0); assert.deepEqual(calls, [])
})
await test('change password: malformed requests are refused', async () => {
  for (const body of [null, {}, { current_password: 'a' }, { new_password: 'a' }, { current_password: '', new_password: 'x' }, { current_password: 1, new_password: 2 }, { current_password: 'x'.repeat(201), new_password: 'y' }]) {
    const x = changeDeps(); const r = await C.handleChangePassword(body, x.d); assert.equal(r.status, 400); assert.deepEqual(x.calls, [])
  }
})
await test('change password: if the flag cannot be cleared, the user is told exactly what happened', async () => {
  const { r } = await change('Temp-Pass-9x!Q', 'river-Lamp-4821', { clearMustChange: async () => { throw new Error('db down') } })
  assert.equal(r.status, 500); assert.equal(r.body.code, 'half_done'); assert.match(r.body.error, /Sign in again with your new password/)
})
await test('change password: a failure to write the audit event does not undo a successful change', async () => {
  const { r } = await change('Temp-Pass-9x!Q', 'river-Lamp-4821', { logEvent: async () => { throw new Error('log down') } }); assert.equal(r.status, 200)
})

// ============================ recover password ============================
const recoverDeps = (over = {}) => {
  const calls = []
  return { calls, d: { user: { id: UUID, email: 'jane.cruz@school.edu' }, rateOk: async () => true,
    setPassword: async (id, pw) => { calls.push(['set', id, pw]) }, clearMustChange: async (id) => { calls.push(['clear', id]) },
    logEvent: async (a) => { calls.push(['log', a]) }, ...over } }
}
await test('recover password: success sets the password, clears the temporary flag and logs recovery', async () => {
  const { calls, d } = recoverDeps(); const r = await C.handleRecoverPassword({ new_password: 'river-Lamp-4821' }, d)
  assert.equal(r.status, 200); assert.deepEqual(calls, [['set', UUID, 'river-Lamp-4821'], ['clear', UUID], ['log', 'password_recovered']])
})
await test('recover password: weak password, malformed request and rate limit are refused', async () => {
  for (const body of [null, {}, { new_password: 'short1' }, { new_password: 'jane.cruz-9999-xx' }]) {
    const { calls, d } = recoverDeps(); const r = await C.handleRecoverPassword(body, d); assert.equal(r.status, 400); assert.deepEqual(calls, [])
  }
  let set = 0; const { d } = recoverDeps({ rateOk: async () => false, setPassword: async () => { set++ } })
  assert.equal((await C.handleRecoverPassword({ new_password: 'river-Lamp-4821' }, d)).status, 429); assert.equal(set, 0)
})

// ============================ admin: reset password ============================
const resetDeps = (over = {}) => {
  const calls = []
  return { calls, d: { caller: { id: ADMIN }, callerIsAdmin: async () => true, getTarget: async (id) => (id === UUID ? { id: UUID, full_name: 'Jane Cruz' } : null),
    setPassword: async (id, pw) => { calls.push(['set', id, pw]) }, setMustChange: async (id, v) => { calls.push(['flag', id, v]) }, logEvent: async (a, id) => { calls.push(['log', a, id]) }, tempPassword: () => 'Tmp-Fixed-77!zK', ...over } }
}
const reset = (body, over) => { const x = resetDeps(over); return C.handleResetPassword(body, x.d).then((r) => ({ r, calls: x.calls })) }

await test('reset password: an admin gets a temporary password, the user is forced to change it, and it is logged', async () => {
  const { r, calls } = await reset({ user_id: UUID })
  assert.equal(r.status, 200); assert.equal(r.body.temporary_password, 'Tmp-Fixed-77!zK'); assert.equal(r.body.name, 'Jane Cruz')
  assert.deepEqual(calls, [['set', UUID, 'Tmp-Fixed-77!zK'], ['flag', UUID, true], ['log', 'password_reset', UUID]])
})
await test('reset password: a non-admin is refused before anything happens', async () => { const { r, calls } = await reset({ user_id: UUID }, { callerIsAdmin: async () => false }); assert.equal(r.status, 403); assert.deepEqual(calls, []) })
await test('reset password: an admin cannot reset their own password this way; unknown users and bad input are refused', async () => {
  assert.equal((await reset({ user_id: ADMIN })).r.body.code, 'self')
  assert.equal((await reset({ user_id: UUID2 })).r.status, 404)
  for (const body of [null, {}, { user_id: 'not-a-uuid' }, { user_id: 5 }]) assert.equal((await reset(body)).r.status, 400)
})
await test('reset password: the real generator is used by default and the password never appears in the log call', async () => {
  const x = resetDeps({ tempPassword: undefined }); const r = await C.handleResetPassword({ user_id: UUID }, x.d)
  assert.equal(r.status, 200); assert.equal(r.body.temporary_password.length, 14)
  assert.ok(!x.calls.filter((c) => c[0] === 'log').some((c) => c.includes(r.body.temporary_password)), 'password leaked into the audit call')
})

// ============================ admin: create user ============================
const createDeps = (over = {}) => {
  const calls = []
  return { calls, d: { callerIsAdmin: async () => true, createAuthUser: async (e, pw) => { calls.push(['auth', e, pw]); return { id: UUID } }, insertProfile: async (row) => { calls.push(['profile', row]); return {} },
    deleteAuthUser: async (id) => { calls.push(['delete', id]) }, tempPassword: () => 'Tmp-Fixed-77!zK', ...over } }
}
const create = (body, over) => { const x = createDeps(over); return C.handleCreateUser(body, x.d).then((r) => ({ r, calls: x.calls })) }
const good = { email: '  Jane.Cruz@School.edu ', full_name: ' Jane Cruz ', department_id: UUID2, roles: ['faculty', 'faculty', 'dept_head'] }

await test('create user: makes a login with a temporary password, a profile that must change it, and returns the password once', async () => {
  const { r, calls } = await create(good)
  assert.equal(r.status, 200); assert.equal(r.body.id, UUID); assert.equal(r.body.temporary_password, 'Tmp-Fixed-77!zK')
  assert.deepEqual(calls[0], ['auth', 'jane.cruz@school.edu', 'Tmp-Fixed-77!zK'])
  assert.deepEqual(calls[1][1], { id: UUID, full_name: 'Jane Cruz', email: 'jane.cruz@school.edu', department_id: UUID2, roles: ['faculty', 'dept_head'], must_change_password: true })
})
await test('create user: non-admins, bad emails, short names and unknown roles are refused before any account is made', async () => {
  assert.equal((await create(good, { callerIsAdmin: async () => false })).r.status, 403)
  for (const bad of [{ ...good, email: 'nope' }, { ...good, full_name: 'J' }, { ...good, roles: ['superuser'] }, { ...good, roles: 'faculty' }, { ...good, department_id: 'x' }, null, {}]) {
    const { r, calls } = await create(bad); assert.equal(r.status, 400, JSON.stringify(bad)); assert.deepEqual(calls, [])
  }
})
await test('create user: a duplicate email is reported clearly and no profile is written', async () => {
  const { r, calls } = await create(good, { createAuthUser: async () => ({ error: 'exists' }) }); assert.equal(r.status, 409); assert.match(r.body.error, /already exists/); assert.deepEqual(calls, [])
})
await test('create user: if the profile cannot be written the new login is deleted (no orphan accounts)', async () => {
  const { r, calls } = await create(good, { insertProfile: async () => ({ error: 'rls' }) }); assert.equal(r.status, 409); assert.deepEqual(calls.map((c) => c[0]), ['auth', 'delete']); assert.deepEqual(calls[1], ['delete', UUID])
})
await test('create user: a user with no roles (awaiting assignment) is allowed', async () => { assert.equal((await create({ ...good, roles: [] })).r.status, 200) })

// ============================ admin: set active ============================
const activeDeps = (over = {}) => {
  const calls = []
  return { calls, d: { caller: { id: ADMIN }, callerIsAdmin: async () => true, updateActiveAsCaller: async (id, a) => { calls.push(['profile', id, a]); return {} }, setBanned: async (id, b) => { calls.push(['ban', id, b]); return {} }, ...over } }
}
const setActive = (body, over) => { const x = activeDeps(over); return C.handleSetActive(body, x.d).then((r) => ({ r, calls: x.calls })) }

await test('deactivate: updates the profile FIRST (as the admin), then blocks the login', async () => { const { r, calls } = await setActive({ user_id: UUID, active: false }); assert.equal(r.status, 200); assert.deepEqual(calls, [['profile', UUID, false], ['ban', UUID, true]]) })
await test('reactivate: restores the profile, then unblocks the login', async () => { const { calls } = await setActive({ user_id: UUID, active: true }); assert.deepEqual(calls, [['profile', UUID, true], ['ban', UUID, false]]) })
await test('deactivate: refused for non-admins, for yourself, and for bad input; nothing is touched', async () => {
  for (const [body, over, status] of [[{ user_id: UUID, active: false }, { callerIsAdmin: async () => false }, 403], [{ user_id: ADMIN, active: false }, {}, 400], [{ user_id: 'x', active: false }, {}, 400], [{ user_id: UUID }, {}, 400], [null, {}, 400]]) {
    const { r, calls } = await setActive(body, over); assert.equal(r.status, status); assert.deepEqual(calls, [])
  }
})
await test('deactivate: if the database refuses (e.g. the last admin), the login is NOT blocked', async () => {
  const { r, calls } = await setActive({ user_id: UUID, active: false }, { updateActiveAsCaller: async () => ({ error: 'cannot deactivate the last admin' }) })
  assert.equal(r.status, 409); assert.match(r.body.error, /last admin/); assert.deepEqual(calls, [])
})
await test('deactivate: if blocking the login fails, the admin is told the exact state', async () => {
  const { r } = await setActive({ user_id: UUID, active: false }, { setBanned: async () => ({ error: 'auth down' }) })
  assert.equal(r.status, 500); assert.equal(r.body.code, 'ban_failed'); assert.match(r.body.error, /marked inactive/)
})
await test('an admin may reactivate themselves (only self-DEactivation is blocked)', async () => { assert.equal((await setActive({ user_id: ADMIN, active: true })).r.status, 200) })

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
