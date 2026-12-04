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

// ============================ password links ============================
import * as R from '../supabase/functions/_shared/passwordReset.ts'
import * as T from '../supabase/functions/_shared/templates.ts'
const NOW = new Date('2026-12-02T00:00:00Z')
const linkDeps = (over = {}) => {
  const calls = [], rows = new Map()
  const d = { now: () => NOW, calls, rows,
    recentCount: async () => 0, invalidateOld: async (id) => { calls.push(['invalidate', id]) },
    store: async (r) => { calls.push(['store', r.kind]); rows.set(r.hash, { profileId: UUID, email: 'jane.cruz@school.edu', expiresAt: r.expiresAt, usedAt: null, active: true }) },
    send: async (to, token, kind, ttl) => { calls.push(['send', to.email, kind, ttl]); d.token = token },
    findActive: async (e) => (e === 'jane.cruz@school.edu' ? { id: UUID, full_name: 'Jane Cruz', email: e } : null),
    lookup: async (h) => rows.get(h) ?? null,
    consume: async (h) => { const r = rows.get(h); if (!r || r.usedAt) return false; r.usedAt = NOW; return true },
    release: async (h) => { rows.get(h).usedAt = null },
    setPassword: async (id, pw) => { calls.push(['set', id, pw]) }, clearMustChange: async (id) => { calls.push(['clear', id]) },
    revokeSessions: async (id) => { calls.push(['revoke', id]) }, logEvent: async (id) => { calls.push(['log', id]) }, notifyChanged: async (id) => { calls.push(['notify', id]) },
    ...over }
  return d
}
await test('link request: a known email gets a 30 minute link; older links are retired first', async () => {
  const d = linkDeps(); const r = await R.handleRequestReset({ email: ' Jane.Cruz@School.edu ' }, d)
  assert.equal(r.status, 200); assert.deepEqual(d.calls, [['invalidate', UUID], ['store', 'reset'], ['send', 'jane.cruz@school.edu', 'reset', 30]])
  assert.ok(d.token.length >= 40); assert.ok(![...d.rows.keys()].includes(d.token), 'the raw token must never be stored')
  assert.equal([...d.rows.values()][0].expiresAt.getTime(), NOW.getTime() + 30 * 60_000)
})
await test('link request: unknown emails get the same answer and send nothing; bad input is refused', async () => {
  const d = linkDeps(); const r = await R.handleRequestReset({ email: 'nobody@school.edu' }, d)
  assert.equal(r.status, 200); assert.deepEqual(r.body, { ok: true }); assert.deepEqual(d.calls, [])
  for (const body of [null, {}, { email: 'nope' }, { email: 5 }]) assert.equal((await R.handleRequestReset(body, linkDeps())).status, 400)
})
await test('link request: over the hourly limit sends nothing, and mail failures never reach the person', async () => {
  const d = linkDeps({ recentCount: async () => R.MAX_LINKS_PER_HOUR }); assert.equal((await R.handleRequestReset({ email: 'jane.cruz@school.edu' }, d)).status, 200); assert.deepEqual(d.calls, [])
  let logged = 0; const e = linkDeps({ send: async () => { throw new Error('smtp down') }, onError: () => { logged++ } })
  const r = await R.handleRequestReset({ email: 'jane.cruz@school.edu' }, e); assert.equal(r.status, 200); assert.equal(logged, 1)
})
await test('new accounts get a 24 hour setup link', async () => {
  const d = linkDeps(); assert.equal(await R.issueLink({ id: UUID, full_name: 'Jane', email: 'jane.cruz@school.edu' }, 'setup', d), true)
  assert.deepEqual(d.calls.at(-1), ['send', 'jane.cruz@school.edu', 'setup', 1440])
})
await test('complete: a good link sets the password once, clears the flag, signs out other sessions and logs it', async () => {
  const d = linkDeps(); await R.handleRequestReset({ email: 'jane.cruz@school.edu' }, d); d.calls.length = 0
  assert.deepEqual((await R.handleCheckToken({ token: d.token }, d)).body, { ok: true, email: 'jane.cruz@school.edu' })
  const r = await R.handleCompleteReset({ token: d.token, new_password: 'river-Lamp-4821' }, d)
  assert.equal(r.status, 200); assert.deepEqual(d.calls, [['set', UUID, 'river-Lamp-4821'], ['clear', UUID], ['revoke', UUID], ['log', UUID], ['notify', UUID]])
  assert.equal((await R.handleCompleteReset({ token: d.token, new_password: 'river-Lamp-4821' }, d)).status, 410, 'a used link must not work again')
  assert.equal((await R.handleCheckToken({ token: d.token }, d)).status, 410)
})
await test('complete: expired, unknown, malformed and deactivated links are refused with nothing changed', async () => {
  const d = linkDeps(); await R.handleRequestReset({ email: 'jane.cruz@school.edu' }, d); d.calls.length = 0
  const later = { ...d, now: () => new Date(NOW.getTime() + 31 * 60_000) }
  assert.equal((await R.handleCompleteReset({ token: d.token, new_password: 'river-Lamp-4821' }, later)).status, 410)
  for (const token of ['x'.repeat(43), 'short', 5, undefined]) assert.equal((await R.handleCompleteReset({ token, new_password: 'river-Lamp-4821' }, d)).status, 410)
  for (const row of d.rows.values()) row.active = false
  assert.equal((await R.handleCompleteReset({ token: d.token, new_password: 'river-Lamp-4821' }, d)).status, 410)
  assert.deepEqual(d.calls, [])
})
await test('complete: a weak password is refused and the link stays usable', async () => {
  const d = linkDeps(); await R.handleRequestReset({ email: 'jane.cruz@school.edu' }, d); d.calls.length = 0
  for (const pw of ['short1', 'jane.cruz-9999-xx']) assert.equal((await R.handleCompleteReset({ token: d.token, new_password: pw }, d)).status, 400)
  assert.equal((await R.handleCompleteReset({ token: d.token, new_password: '' }, d)).status, 400)
  assert.deepEqual(d.calls, []); assert.equal((await R.handleCompleteReset({ token: d.token, new_password: 'river-Lamp-4821' }, d)).status, 200)
})
await test('complete: if saving fails the link is released so the person can retry', async () => {
  const d = linkDeps({ setPassword: async () => { throw new Error('auth down') } }); await R.handleRequestReset({ email: 'jane.cruz@school.edu' }, d)
  assert.equal((await R.handleCompleteReset({ token: d.token, new_password: 'river-Lamp-4821' }, d)).status, 500)
  assert.equal((await R.handleCheckToken({ token: d.token }, d)).status, 200)
})
await test('complete: two submissions at once, only one wins', async () => {
  const d = linkDeps(); await R.handleRequestReset({ email: 'jane.cruz@school.edu' }, d); d.calls.length = 0
  const results = await Promise.all([1, 2].map(() => R.handleCompleteReset({ token: d.token, new_password: 'river-Lamp-4821' }, d)))
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 410]); assert.equal(d.calls.filter((c) => c[0] === 'set').length, 1)
})
await test('link email: carries the site link and token, states the lifetime, and never contains a password', () => {
  const env = (k) => ({ APP_URL: 'https://app.example.edu/' })[k]
  const m = T.resetLinkEmail(env, { name: 'Jane <b>' }, 'tok_123-abc', 'reset', 30)
  assert.match(m.text, /https:\/\/app\.example\.edu\/reset-password\?token=tok_123-abc/); assert.match(m.html, /expires in 30 minutes/); assert.ok(!m.html.includes('<b>'))
  assert.match(T.resetLinkEmail(env, { name: 'J' }, 't', 'setup', 1440).text, /expires in 24 hours/)
  assert.match(T.resetLinkEmail((k) => (k === 'VERCEL_PROJECT_PRODUCTION_URL' ? 'x.vercel.app' : undefined), { name: 'J' }, 't', 'reset', 30).text, /https:\/\/x\.vercel\.app\/reset-password/)
  assert.throws(() => T.resetLinkEmail(() => undefined, { name: 'J' }, 't', 'reset', 30), /Site address/)
})

// ============================ admin: create user ============================
const createDeps = (over = {}) => {
  const calls = []
  return { calls, d: { callerIsAdmin: async () => true, createAuthUser: async (e, pw) => { calls.push(['auth', e, pw]); return { id: UUID } }, insertProfile: async (row) => { calls.push(['profile', row]); return {} },
    deleteAuthUser: async (id) => { calls.push(['delete', id]) }, tempPassword: () => 'Tmp-Fixed-77!zK', ...over } }
}
const create = (body, over) => { const x = createDeps(over); return C.handleCreateUser(body, x.d).then((r) => ({ r, calls: x.calls })) }
const good = { email: '  Jane.Cruz@School.edu ', full_name: ' Jane Cruz ', department_id: UUID2, roles: ['faculty', 'faculty'] }

await test('create user: makes a login with a random password, a profile that must set its own, and returns no password', async () => {
  const { r, calls } = await create(good)
  assert.equal(r.status, 200); assert.deepEqual(r.body, { id: UUID }) // no password is ever returned
  assert.deepEqual(calls[0], ['auth', 'jane.cruz@school.edu', 'Tmp-Fixed-77!zK'])
  assert.deepEqual(calls[1][1], { id: UUID, full_name: 'Jane Cruz', email: 'jane.cruz@school.edu', department_id: UUID2, roles: ['faculty'], must_change_password: true })
})
await test('create user: non-admins, bad emails, short names and unknown roles are refused before any account is made', async () => {
  assert.equal((await create(good, { callerIsAdmin: async () => false })).r.status, 403)
  for (const bad of [{ ...good, email: 'nope' }, { ...good, full_name: 'J' }, { ...good, roles: ['superuser'] }, { ...good, roles: 'faculty' }, { ...good, roles: ['dept_head'] }, { ...good, department_id: 'x' }, null, {}]) {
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

// ============================ admin: email a temporary password ============================
const tempDeps = (over = {}) => {
  const calls = []
  return { calls, d: { caller: { id: ADMIN }, callerIsAdmin: async () => true, findTarget: async (id) => ({ id, full_name: 'Jane Cruz', email: 'jane@school.edu' }), setPassword: async (id, pw) => { calls.push(['set', id, pw]) },
    markTemporary: async (id, at) => { calls.push(['mark', id, at.toISOString()]) }, revokeSessions: async (id) => { calls.push(['revoke', id]) }, send: async (to, pw, h) => { calls.push(['send', to.email, pw, h]) },
    tempPassword: () => 'Tmp-Fixed-77!zK', now: () => new Date('2026-12-03T00:00:00Z'), ...over } }
}
const sendTemp = (body, over) => { const x = tempDeps(over); return C.handleSendTempPassword(body, x.d).then((r) => ({ r, calls: x.calls })) }

await test('temp password: sets it, flags the account with a 24 hour expiry, ends old sessions, emails it, and never returns it', async () => {
  const { r, calls } = await sendTemp({ profile_id: UUID })
  assert.equal(r.status, 200); assert.deepEqual(r.body, { emailed: true, email_status: 'pending', email: 'jane@school.edu' })
  assert.ok(!JSON.stringify(r).includes('Tmp-Fixed'))
  assert.deepEqual(calls.map((c) => c[0]), ['set', 'mark', 'revoke', 'send']); assert.equal(calls[1][2], '2026-12-04T00:00:00.000Z'); assert.deepEqual(calls[3], ['send', 'jane@school.edu', 'Tmp-Fixed-77!zK', 24])
})
await test('temp password: refused for non-admins, yourself, bad input and inactive accounts; nothing is touched', async () => {
  assert.equal((await sendTemp({ profile_id: UUID }, { callerIsAdmin: async () => false })).r.status, 403)
  assert.equal((await sendTemp({ profile_id: ADMIN })).r.status, 400)
  assert.equal((await sendTemp({ profile_id: 'x' })).r.status, 400)
  const { r, calls } = await sendTemp({ profile_id: UUID }, { findTarget: async () => null }); assert.equal(r.status, 404); assert.deepEqual(calls, [])
})
await test('temp password: a mail failure is reported as not emailed (the admin can send again)', async () => {
  const { r } = await sendTemp({ profile_id: UUID }, { send: async () => { throw Object.assign(new Error('x'), { code: 'EAUTH' }) } })
  assert.equal(r.status, 200); assert.deepEqual(r.body, { emailed: false, email_status: 'declined', reason: 'EAUTH' })
})
await test('change password: an expired temporary password is refused before any change', async () => {
  const { r, calls } = await change('Temp-Pass-9x!Q', 'river-Lamp-4821', { tempExpired: async () => true }); assert.equal(r.status, 403); assert.equal(r.body.code, 'temp_expired'); assert.deepEqual(calls, [])
})
await test('temp password email: shows the password once, escapes the name, states the 24 hours', () => {
  const m = T.tempPasswordEmail((k) => (k === 'APP_URL' ? 'https://app.example.edu' : undefined), { name: 'Jane <b>' }, 'Tmp-Fixed-77!zK', 24)
  assert.match(m.text, /Tmp-Fixed-77!zK/); assert.match(m.html, /expires in 24 hours/); assert.ok(!m.html.includes('<b>')); assert.match(m.text, /https:\/\/app\.example\.edu/)
})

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
