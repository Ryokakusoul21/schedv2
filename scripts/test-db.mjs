import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import assert from 'node:assert/strict'
import { mock } from 'node:test'
import { readFileSync, readdirSync } from 'node:fs'

const db = new PGlite({ extensions: { btree_gist, pgcrypto } })
await db.exec(`create extension if not exists pgcrypto;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true),'')::uuid $$;
create role authenticated; create role anon; create role service_role;
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;`)
// Storage metadata is enough to exercise the migrations' SQL policies locally.
await db.exec(`create schema storage;
  create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects(bucket_id text references storage.buckets, name text, primary key(bucket_id, name));
  create function storage.foldername(path text) returns text[] language sql immutable as $$
    select (string_to_array(path, '/'))[1:array_length(string_to_array(path, '/'), 1)-1]
  $$;
  alter table storage.objects enable row level security;
  grant usage on schema storage to authenticated;
  grant select, insert, update, delete on storage.objects to authenticated;`)

const migrations = readdirSync('supabase/migrations').filter(name => name.endsWith('.sql')).sort()
assert.ok(migrations.length > 0, 'No database migrations found')
for (const [index, name] of migrations.entries()) {
  const version = String(index + 1).padStart(4, '0')
  assert.ok(name.startsWith(version + '_'), `Expected migration ${version}, found ${name}`)
  await db.exec(readFileSync(`supabase/migrations/${name}`, 'utf8'))
}
console.log(`Applied ${migrations.length} migrations through ${migrations.at(-1)}`)

const ids = { admin: crypto.randomUUID(), head: crypto.randomUUID(), fac: crypto.randomUUID(), other: crypto.randomUUID(), reg: crypto.randomUUID(), none: crypto.randomUUID() }
for (const id of Object.values(ids)) await db.query('insert into auth.users values ($1)', [id])
const [cs, ed] = (await db.query(`insert into departments(name) values ('CS'),('Education') returning id`)).rows.map(r => r.id)
const prof = (id, n, d, roles) => db.query('insert into profiles(id,full_name,department_id,roles) values ($1,$2,$3,$4)', [id, n, d, roles])
await prof(ids.admin, 'Ada Admin', null, '{admin}')
await prof(ids.head, 'Hal Head', cs, '{dept_head,faculty}')
await prof(ids.fac, 'Fay Faculty', cs, '{faculty}')
await prof(ids.other, 'Otto Other', ed, '{faculty}')
await prof(ids.reg, 'Rhea Registrar', null, '{registrar}')
await prof(ids.none, 'Nina Newhire', null, '{}')
await db.query('update departments set head_id=$1 where id=$2', [ids.head, cs])
const bld = (await db.query(`insert into buildings(name) values ('Main') returning id`)).rows[0].id
const room = async (code, owner) => (await db.query(`insert into rooms(code,short_code,name,building_id,capacity,owner_department_id,designation) values ($1,replace($1,'-',''),$1,$2,30,$3::uuid,case when $3::uuid is null then 'shared' else 'department' end) returning id`, [code, bld, owner])).rows[0].id
const shared = await room('SH-1', null), csRoom = await room('CS-1', cs)

const as = (id) => db.exec(`select set_config('app.uid','${id}',false)`)
const book = (r, s, e, src = 'form', extra = {}) => db.query(`select * from book_room($1,$2,$3,'t',$4::booking_source,null,$5::booking_kind,$6)`, [r, s, e, src, extra.kind ?? 'adhoc', extra.walk ?? false])
const T = (h, m = '00') => `2030-01-01T${String(h).padStart(2, '0')}:${m}:00+08:00`
let pass = 0, fail = 0
const check = async (name, fn, expectErr) => {
  try { await fn(); if (expectErr) { fail++; console.log('FAIL', name, '(expected error)') } else { pass++; console.log('ok  ', name) } }
  catch (e) { if (expectErr && e.message.includes(expectErr)) { pass++; console.log('ok  ', name) } else { fail++; console.log('FAIL', name, '-', e.message) } }
}

await as(ids.fac)
const reserveVenue = (campus, venue, start = 9, end = 11) => db.query(
  'select reserve_venue($1,$2,$3,$4,$5) id', [campus, venue, T(start), T(end), 'Event'])
await as(ids.reg)
await check('registrar cannot reserve a room', () => book(shared, T(9), T(10)), 'cannot book rooms')
await check('registrar cannot reserve campus venues', () => reserveVenue('Annex B', 'Court and stage'), 'Booking requires')
await check('registrar QR scan is status only', async () => {
  const result = await db.query("select room_scan('SH-1')->>'can_book' allowed")
  if (result.rows[0].allowed !== 'false') throw new Error('Walk-in offered')
})
await check('registrar cannot start a walk-in', () => db.query("select walk_in($1,'SH1',null,30)", [ids.reg]), 'only faculty')
await as(ids.fac)
await check('Main stage books independently', () => reserveVenue('Granby Main', 'Stage'))
await check('combined request names the occupied stage', () => reserveVenue('Granby Main', 'Court and stage', 10, 12), 'Granby Main Stage')
await check('failed combined request leaves Main court free', () => reserveVenue('Granby Main', 'Court'))
let bothId
await check('Annex court and stage book together while Main is busy', async () => {
  bothId = (await reserveVenue('Annex B', 'Court and stage')).rows[0].id
})
await check('combined reservation holds the court', () => reserveVenue('Annex B', 'Court'), 'Annex B Court')
await check('combined reservation holds the stage', () => reserveVenue('Annex B', 'Stage'), 'Annex B Stage')
await check('back-to-back venue bookings are allowed', () => reserveVenue('Annex B', 'Court and stage', 11, 12))
await as(ids.other)
await check('only the owner can cancel a venue reservation', () => db.query('select cancel_venue_booking($1)', [bothId]), 'cannot be cancelled')
await as(ids.fac)
await check('cancelling a combined reservation releases both', async () => {
  await db.query('select cancel_venue_booking($1)', [bothId])
  await reserveVenue('Annex B', 'Court and stage')
})
await check('shared room books instantly', async () => { const r = await book(shared, T(9), T(10)); if (r.rows[0].status !== 'confirmed') throw new Error(r.rows[0].status) })
await as(ids.other)
await check('overlap rejected (same room)', () => book(shared, T(9), T(11)), 'conflict')
await check('partial overlap rejected', () => book(shared, T(8), T(9).replace('09','09').replace(':00:00+', ':30:00+')), 'conflict')
await check('back-to-back allowed', () => book(shared, T(10), T(11)))
await check('other dept room -> pending + request', async () => { const r = await book(csRoom, T(9), T(10)); if (r.rows[0].status !== 'pending') throw new Error(r.rows[0].status) })
await as(ids.fac)
await check('pending slot is held (blocks others)', () => book(csRoom, T(9), T(10)), 'conflict')
await as(ids.other)
await check('non-approver cannot decide', () => db.query(`select decide_booking((select booking_id from approval_requests limit 1), true)`), 'forbidden')
await as(ids.head)
await check('owning head approves', () => db.query(`select decide_booking((select booking_id from approval_requests limit 1), true)`))
await check('approved -> confirmed', async () => { const r = await db.query(`select status from bookings where room_id=$1`, [csRoom]); if (r.rows[0].status !== 'confirmed') throw new Error(r.rows[0].status) })
await as(ids.admin)
await check('admin cannot book', () => book(shared, T(14), T(15)), 'forbidden')
await as(ids.fac)
await check('faculty cannot create class kind', () => book(shared, T(14), T(15), 'form', { kind: 'class' }), 'forbidden')
await check('walk-in must start now', () => book(shared, T(14), T(15), 'qr', { walk: true }), 'walk-ins')
await check('declined frees the slot', async () => {
  await as(ids.other); const b = (await book(csRoom, T(12), T(13))).rows[0]
  await as(ids.head); await db.query('select decide_booking($1,false)', [b.id])
  await as(ids.fac); await book(csRoom, T(12), T(13))
})
await check('direct insert blocked by exclusion constraint (even bypassing RPC)', () =>
  db.query(`insert into bookings(room_id,user_id,title,source,status,time_range) values ($1,$2,'x','form','confirmed',tstzrange($3,$4))`, [shared, ids.fac, T(9), T(10)]), 'no_double_booking')
// ---------------- QR walk-in ----------------
// Real walk-ins start at the database clock. Run these cases during the fixture building's open day.
mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-24T11:00:00+08:00') })
const noUser = () => db.exec(`select set_config('app.uid','',false)`)
const q1 = await room('Q-1', null), q2 = await room('Q-2', null), q3 = await room('Q-3', null)
const tok = async (code) => (await db.query('select qr_token($1) t', [code])).rows[0].t
const walk = (uid, code, token, mins = 60) => db.query('select * from walk_in($1,$2,$3,$4)', [uid, code, token, mins])
const raw = (rm, uid, kind, status, s, e, ci = false) =>
  db.query(`insert into bookings(room_id,user_id,title,source,status,kind,time_range) values ($1,$2,'x','form',$3,$4,tstzrange(now() + $5::interval, now() + $6::interval))`, [rm, uid, status, kind, s, e])
const minutesOf = async (id) => Number((await db.query(`select extract(epoch from upper(time_range)-lower(time_range))/60 m from bookings where id=$1`, [id])).rows[0].m)

await as(ids.fac)
await check('scan shows free status + can_book', async () => { const r = (await db.query(`select room_scan('Q-1') j`)).rows[0].j; if (r.status !== 'free' || !r.can_book) throw new Error(JSON.stringify(r)) })
await as(ids.admin)
await check('non-faculty scan sees status only', async () => { const r = (await db.query(`select room_scan('Q-1') j`)).rows[0].j; if (r.can_book) throw new Error('can_book true') })
await noUser()
await check('walk-in rejects bad token', () => walk(ids.fac, 'Q-1', 'deadbeef'), 'invalid or revoked')
await check('walk-in refuses non-faculty (admin)', async () => walk(ids.admin, 'Q-1', await tok('Q-1')), 'only faculty')
await check('walk-in books now, checked in', async () => { const r = (await walk(ids.fac, 'Q-1', await tok('Q-1'), 45)).rows[0]; if (!r.checked_in_at || !r.walk_in || r.status !== 'confirmed') throw new Error(JSON.stringify(r)) })
await check('second walk-in in same room conflicts', async () => walk(ids.other, 'Q-1', await tok('Q-1')), 'conflict')
await check('typed short code works', () => walk(ids.fac, 'q2', null, 30))
await check('walk-in capped at 2 hours', async () => { const r = (await walk(ids.fac, 'Q-3', await tok('Q-3'), 500)).rows[0]; const m = await minutesOf(r.id); if (Math.round(m) !== 120) throw new Error(m) })
const q4 = await room('Q-4', null)
await raw(q4, ids.head, 'class', 'confirmed', '30 minutes', '90 minutes')
await check('walk-in capped by next class', async () => { const r = (await walk(ids.fac, 'Q-4', await tok('Q-4'), 120)).rows[0]; const m = await minutesOf(r.id); if (m > 30 || m < 28) throw new Error(m) })
const q5 = await room('Q-5', null)
await raw(q5, ids.head, 'class', 'confirmed', '-10 minutes', '50 minutes')
await check('room in class: scan=in_use, walk-in rejected', async () => {
  await as(ids.fac); const r = (await db.query(`select room_scan('Q-5') j`)).rows[0].j; if (r.status !== 'in_use') throw new Error(r.status)
  await noUser(); await walk(ids.fac, 'Q-5', await tok('Q-5'))
}, 'conflict')
const q6 = await room('Q-6', null)
await raw(q6, ids.head, 'class', 'confirmed', '10 minutes', '70 minutes')
await check('class in 10 min: scan=class_soon', async () => { await as(ids.fac); const r = (await db.query(`select room_scan('Q-6') j`)).rows[0].j; if (r.status !== 'class_soon') throw new Error(r.status) })
const q7 = await room('Q-7', null)
await raw(q7, ids.fac, 'adhoc', 'confirmed', '-20 minutes', '40 minutes')
await check('unused booking past grace -> takeover, old one released', async () => {
  await as(ids.other); const r = (await db.query(`select room_scan('Q-7') j`)).rows[0].j; if (r.status !== 'takeover') throw new Error(r.status)
  await noUser(); await walk(ids.other, 'Q-7', await tok('Q-7'), 30)
  const s = (await db.query(`select status from bookings where room_id=$1 and not walk_in`, [q7])).rows[0].status; if (s !== 'released') throw new Error(s)
})
const q8 = await room('Q-8', null)
await raw(q8, ids.fac, 'adhoc', 'confirmed', '-3 minutes', '57 minutes')
await check('scanning own booking = check-in (no new booking)', async () => {
  await walk(ids.fac, 'Q-8', await tok('Q-8'))
  const r = (await db.query(`select count(*) n, bool_and(checked_in_at is not null) ci from bookings where room_id=$1`, [q8])).rows[0]
  if (Number(r.n) !== 1 || !r.ci) throw new Error(JSON.stringify(r))
})
const q9 = await room('Q-9', cs)
let provId
await check("other dept's free room -> provisional, head notified", async () => {
  const r = (await walk(ids.other, 'Q-9', await tok('Q-9'), 90)).rows[0]; provId = r.id
  if (r.status !== 'provisional') throw new Error(r.status)
  const n = (await db.query(`select count(*) n from notifications where user_id=$1 and type='approval_request'`, [ids.head])).rows[0].n
  if (Number(n) < 1) throw new Error('no notification')
})
await as(ids.other)
await check('non-owner cannot revoke provisional', () => db.query('select revoke_provisional($1)', [provId]), 'forbidden')
await as(ids.head)
await check('owning head revokes provisional', async () => { await db.query('select revoke_provisional($1)', [provId]); const s = (await db.query('select status from bookings where id=$1', [provId])).rows[0].status; if (s !== 'cancelled') throw new Error(s) })
await noUser()
await check('revoked QR token stops working', async () => { const t = await tok('Q-9'); await db.query(`update rooms set qr_secret='rotated' where code='Q-9'`); await walk(ids.fac, 'Q-9', t) }, 'invalid or revoked')

// ---------------- dashboards / admin / safeguards ----------------
mock.timers.setTime(Date.parse('2026-11-25T06:59:00+08:00'))
await check('hours: a QR walk-in one minute before opening is refused',
  async () => walk(ids.fac, 'Q-1', await tok('Q-1'), 30), 'opening hours')
mock.timers.reset()
await as(ids.none)
await check('account with no roles cannot book', () => book(shared, T(16), T(17)), 'cannot book')
await as(ids.fac)
await check('faculty cannot read head dashboard', () => db.query('select head_dashboard()'), 'forbidden')
await check('faculty cannot read registrar dashboard', () => db.query('select registrar_dashboard()'), 'forbidden')
await check('faculty cannot read admin dashboard', () => db.query('select admin_dashboard()'), 'forbidden')
await as(ids.head)
await check('head dashboard returns real numbers', async () => {
  const j = (await db.query('select head_dashboard() j')).rows[0].j
  if (j.department !== 'CS' || typeof j.utilization_pct !== 'number' || j.util_by_day.length !== 7 || j.rooms < 2) throw new Error(JSON.stringify(j))
})
await as(ids.reg)
await check('registrar dashboard shape + counts', async () => {
  const j = (await db.query('select registrar_dashboard() j')).rows[0].j
  if (j.buildings !== 1 || j.peak_hours.length !== 24 || j.util_by_building.length !== 1 || j.shared_rooms < 5 || j.least_used.length !== 5) throw new Error(JSON.stringify(j))
})
await check('registrar cannot open admin dashboard', () => db.query('select admin_dashboard()'), 'forbidden')
await as(ids.admin)
await check('admin dashboard counts awaiting-role user', async () => {
  const j = (await db.query('select admin_dashboard() j')).rows[0].j
  if (j.awaiting_role !== 1 || j.by_role.admin !== 1 || j.by_role.registrar !== 1) throw new Error(JSON.stringify(j))
})
await check('role change is audited', async () => {
  await db.query(`update profiles set roles = '{faculty}' where id = $1`, [ids.none])
  const r = (await db.query(`select actor_id, detail from audit_log where action = 'role_changed' order by id desc limit 1`)).rows[0]
  if (r.actor_id !== ids.admin || r.detail.to[0] !== 'faculty') throw new Error(JSON.stringify(r))
})
await check('Super Administrator department head assignment grants Head of Department access', async () => {
  await db.query('update departments set head_id=$1 where id=$2', [ids.fac, ed])
  const roles = (await db.query('select roles from profiles where id=$1', [ids.fac])).rows[0].roles
  if (!roles.includes('dept_head')) throw new Error(JSON.stringify(roles))
})
await check('Super Administrator deputy assignment grants Head of Department access', async () => {
  await db.query('update departments set deputy_id=$1 where id=$2', [ids.other, ed])
  const roles = (await db.query('select roles from profiles where id=$1', [ids.other])).rows[0].roles
  if (!roles.includes('dept_head')) throw new Error(JSON.stringify(roles))
})
await check('removing one assignment preserves access while another department still assigns the person', async () => {
  await db.query('update departments set head_id=$1 where id=$2', [ids.fac, cs])
  await db.query('update departments set head_id=null where id=$1', [ed])
  const roles = (await db.query('select roles from profiles where id=$1', [ids.fac])).rows[0].roles
  if (!roles.includes('dept_head')) throw new Error(JSON.stringify(roles))
})
await check('removing the final head or deputy assignment removes Head of Department access', async () => {
  await db.query('update departments set head_id=null, deputy_id=null where id=$1', [cs])
  await db.query('update departments set deputy_id=null where id=$1', [ed])
  const rows = (await db.query('select id,roles from profiles where id=any($1::uuid[])', [[ids.fac, ids.other]])).rows
  if (rows.some(r => r.roles.includes('dept_head'))) throw new Error(JSON.stringify(rows))
  await db.query('update departments set head_id=$1 where id=$2', [ids.head, cs])
})
await check('admin cannot manually grant or remove the derived Head of Department role', async () => {
  await db.query(`update profiles set roles='{faculty,dept_head}' where id=$1`, [ids.none])
  let roles = (await db.query('select roles from profiles where id=$1', [ids.none])).rows[0].roles
  if (roles.includes('dept_head')) throw new Error(`unassigned account retained role: ${roles}`)
  await db.query(`update profiles set roles='{faculty}' where id=$1`, [ids.head])
  roles = (await db.query('select roles from profiles where id=$1', [ids.head])).rows[0].roles
  if (!roles.includes('dept_head')) throw new Error(`assigned head lost role: ${roles}`)
})
await check('deactivation is audited', async () => {
  await db.query(`update profiles set active = false where id = $1`, [ids.none])
  const r = (await db.query(`select 1 from audit_log where action = 'user_deactivated'`)).rows; if (!r.length) throw new Error('missing')
})
await check('cannot remove the last admin', () => db.query(`update profiles set roles = '{faculty}' where id = $1`, [ids.admin]), 'last admin')
await check('cannot deactivate the last admin', () => db.query(`update profiles set active = false where id = $1`, [ids.admin]), 'last admin')
await check('room code must differ from short code', () => db.query(`insert into rooms(code,short_code,name,building_id,capacity) values ('ZZ1','ZZ1','z',$1,10)`, [bld]), 'rooms_code_ne_short')
await check('room codes must be upper-case', () => db.query(`insert into rooms(code,short_code,name,building_id,capacity) values ('zz2','ZZ2','z',$1,10)`, [bld]), 'rooms_codes_upper')

// ---------------- auto-find / waitlist / recurrence / reminders ----------------
// (earlier blocks left admin as the only admin and `none` deactivated; re-activate for the booking tests)
await noUser()
await db.query(`update profiles set active = true, roles = '{faculty}' where id = $1`, [ids.none])
const annex = (await db.query(`insert into buildings(name) values ('Annex') returning id`)).rows[0].id
const roomX = async (code, { cap = 30, b = bld, equip = [], acc = false, owner = null, maint = false } = {}) =>
  (await db.query(`insert into rooms(code,short_code,name,building_id,capacity,equipment,accessible,owner_department_id,under_maintenance,designation) values ($1,replace($1,'-',''),$1,$2,$3,$4,$5,$6::uuid,$7,case when $6::uuid is null then 'shared' else 'department' end) returning id`, [code, b, cap, equip, acc, owner, maint])).rows[0].id
const fA = await roomX('F-A', { cap: 40, equip: ['projector', 'whiteboard'] })
const fB = await roomX('F-B', { cap: 100, equip: ['projector'] })
const fC = await roomX('F-C', { cap: 20, b: annex, acc: true })
const fD = await roomX('F-D', { cap: 45, equip: ['projector', 'whiteboard'], owner: cs })
await roomX('F-M', { cap: 40, equip: ['projector'], maint: true })
const D2 = (h, m = '00') => `2030-01-02T${String(h).padStart(2, '0')}:${m}:00+08:00`
const find = async (s, e, cap = null, equip = [], acc = false, bldg = null) => (await db.query('select find_rooms($1,$2,$3,$4,$5,$6) j', [s, e, cap, equip, acc, bldg])).rows[0].j
const names = (j) => j.results.map((r) => r.name)

await as(ids.other)
await check('find: hard filters + ranking order + instant/needs-approval labels', async () => {
  const j = await find(D2(10), D2(11), 35, ['projector'])
  const n = names(j)
  if (n.join() !== 'F-A,F-D,F-B' && n.join() !== 'F-A,F-B,F-D') throw new Error(n.join())
  if (n[0] !== 'F-A') throw new Error('best fit should rank first: ' + n.join())
  const byName = Object.fromEntries(j.results.map((r) => [r.name, r]))
  if (!byName['F-A'].instant || byName['F-D'].instant) throw new Error('labels wrong')
  if (n.includes('F-M')) throw new Error('maintenance room returned')
  if (n.some((x) => x.startsWith('Q-') || x === 'SH-1')) throw new Error('capacity filter leaked 30-seat rooms')
})
await check('find: equipment is a hard filter', async () => { const n = names(await find(D2(10), D2(11), 35, ['projector', 'whiteboard'])); if (n.includes('F-B') || !n.includes('F-A')) throw new Error(n.join()) })
await check('find: accessibility is a hard filter', async () => { const n = names(await find(D2(10), D2(11), 15, [], true)); if (n.join() !== 'F-C') throw new Error(n.join()) })
await as(ids.fac)
await book(fA, D2(10), D2(11))
await as(ids.other)
await check('find: room must be free for the FULL range (partial overlap excluded)', async () => {
  for (const [s, e] of [[D2(10), D2(11)], [D2(10, '30'), D2(11, '30')], [D2(9, '30'), D2(10, '30')]]) if (names(await find(s, e, 35, ['projector'])).includes('F-A')) throw new Error('F-A offered while booked ' + s)
  if (!names(await find(D2(11), D2(12), 35, ['projector'])).includes('F-A')) throw new Error('adjacent slot should be free')
})
await check('find: preferred building empty -> falls back to other buildings', async () => { const j = await find(D2(10), D2(11), 35, ['projector'], false, annex); if (!j.relaxed_building || !j.results.length) throw new Error(JSON.stringify(j).slice(0, 200)) })
await check('find: nothing free -> nearest alternative times, nearest first', async () => {
  await as(ids.fac); await book(fB, D2(10), D2(11)); await as(ids.other); await book(fD, D2(10), D2(11))
  const j = await find(D2(10), D2(11), 35, ['projector'])
  if (j.results.length) throw new Error('should be empty')
  if (!j.alternative_times.length || j.alternative_times.length > 3) throw new Error('alts ' + j.alternative_times.length)
  if (new Date(j.alternative_times[0].start).getTime() !== new Date(D2(11)).getTime()) throw new Error('first alt ' + j.alternative_times[0].start)
  if (!j.alternative_times[0].top_room.name) throw new Error('no top room')
})
await as(ids.admin)
await check('find: admin cannot search', () => find(D2(10), D2(11)), 'forbidden')

// waitlist
await as(ids.other)
let wl1, wl2
await check('waitlist: join specific room, join again is idempotent', async () => {
  wl1 = (await db.query('select * from join_waitlist($1,$2,$3)', [fA, D2(10), D2(11)])).rows[0]
  const again = (await db.query('select * from join_waitlist($1,$2,$3)', [fA, D2(10, '15'), D2(10, '45')])).rows[0]
  if (wl1.id !== again.id) throw new Error('duplicate created')
})
await check('waitlist: join any room', async () => { wl2 = (await db.query('select * from join_waitlist(null,$1,$2)', [D2(10), D2(11)])).rows[0] })
await as(ids.fac)
await check('cancel by non-owner is forbidden', async () => { await as(ids.other); await db.query(`select cancel_booking((select id from bookings where room_id=$1 limit 1))`, [fA]) }, 'forbidden')
await check('cancel frees slot and notifies waitlist (specific + any-room)', async () => {
  await as(ids.fac); await db.query(`select cancel_booking((select id from bookings where room_id=$1 limit 1))`, [fA])
  const r = (await db.query(`select count(*) n from notifications where user_id=$1 and type='waitlist'`, [ids.other])).rows[0].n
  if (Number(r) !== 2) throw new Error('notifications: ' + r)
  const un = (await db.query(`select count(*) n from waitlist where notified_at is null and user_id=$1`, [ids.other])).rows[0].n
  if (Number(un) !== 0) throw new Error('not marked notified')
})
await check('freed slot can be booked again; cancelling twice fails', async () => { await book(fA, D2(10), D2(11)); await db.query(`select cancel_booking((select id from bookings where room_id=$1 and status='confirmed' limit 1))`, [fA]); await db.query(`select cancel_booking((select id from bookings where room_id=$1 and status='cancelled' limit 1))`, [fA]) }, 'nothing to cancel')
await as(ids.other)
await check('leave waitlist', async () => { await db.query('select leave_waitlist($1)', [wl1.id]); const n = (await db.query('select count(*) n from waitlist where id=$1', [wl1.id])).rows[0].n; if (Number(n) !== 0) throw new Error('still there') })

// recurrence
await noUser()
const rec = (s, e, pat, until, skip = false) => db.query('select book_recurring($1,$2,$3,$4,$5,$6,null,$7) j', [shared, s, e, 'Weekly sync', pat, until, skip])
await as(ids.fac)
await check('recurring weekly: every date booked under one series (holidays no longer exist)', async () => {
  const j = (await rec('2030-02-04T10:00:00+08:00', '2030-02-04T11:00:00+08:00', 'weekly', '2030-03-04')).rows[0].j
  if (j.booked !== 5 || j.skipped.length !== 0) throw new Error(JSON.stringify(j))
  const n = (await db.query(`select count(distinct series_id) s, count(*) c from bookings where series_id=$1`, [j.series_id])).rows[0]; if (Number(n.s) !== 1 || Number(n.c) !== 5) throw new Error(JSON.stringify(n))
})
await as(ids.other)
await book(shared, '2030-06-11T10:00:00+08:00', '2030-06-11T11:00:00+08:00')
await as(ids.fac)
await check('recurring with a conflict: all-or-nothing by default (nothing saved)', async () => {
  await rec('2030-06-04T10:00:00+08:00', '2030-06-04T11:00:00+08:00', 'weekly', '2030-06-25').catch(async (e) => {
    const n = (await db.query(`select count(*) c from bookings where room_id=$1 and title='Weekly sync' and lower(time_range) >= '2030-06-01'`, [shared])).rows[0].c
    if (Number(n) !== 0) throw new Error('partial save: ' + n)
    throw e
  })
}, 'conflict')
await check('recurring with skip_conflicts: books the rest and reports the conflict', async () => {
  const j = (await rec('2030-06-04T10:00:00+08:00', '2030-06-04T11:00:00+08:00', 'weekly', '2030-06-25', true)).rows[0].j
  if (j.booked !== 3 || j.skipped.length !== 1 || j.skipped[0].reason !== 'conflict') throw new Error(JSON.stringify(j))
})
await check('recurring: more than 100 dates rejected', () => rec('2030-07-01T10:00:00+08:00', '2030-07-01T11:00:00+08:00', 'daily', '2030-12-31'), 'too many')
await check('recurring: end before start rejected', () => rec('2030-07-10T10:00:00+08:00', '2030-07-10T11:00:00+08:00', 'weekly', '2030-07-01'), 'within a year')
await check('booking in the past rejected', () => book(shared, '2020-01-01T10:00:00+08:00', '2020-01-01T11:00:00+08:00'), 'past')
await check('cancel whole series', async () => {
  const id = (await db.query(`select id from bookings where title='Weekly sync' and lower(time_range) = '2030-02-04T10:00:00+08:00'`)).rows[0].id
  const n = (await db.query('select cancel_booking($1,true) n', [id])).rows[0].n; if (n !== 5) throw new Error('cancelled ' + n)
})

// series approval: one request notification, one decision covers all dates
await as(ids.other)
let sid
await check('recurring in another dept room: pending series, head gets ONE notification', async () => {
  const before = Number((await db.query(`select count(*) n from notifications where user_id=$1 and type='approval_request'`, [ids.head])).rows[0].n)
  const j = (await db.query(`select book_recurring($1,$2,$3,'Seminar','weekly','2030-08-26',null,false) j`, [csRoom, '2030-08-05T14:00:00+08:00', '2030-08-05T15:00:00+08:00'])).rows[0].j
  sid = j.series_id
  const st = (await db.query(`select count(*) n from bookings where series_id=$1 and status='pending'`, [sid])).rows[0].n; if (Number(st) !== 4) throw new Error('pending ' + st)
  const after = Number((await db.query(`select count(*) n from notifications where user_id=$1 and type='approval_request'`, [ids.head])).rows[0].n)
  if (after - before !== 1) throw new Error('notifications ' + (after - before))
})
await as(ids.head)
await check('one approval decides the whole series', async () => {
  await db.query(`select decide_booking((select id from bookings where series_id=$1 order by lower(time_range) limit 1), true)`, [sid])
  const r = (await db.query(`select count(*) filter (where status='confirmed') c, count(*) n from bookings where series_id=$1`, [sid])).rows[0]; if (Number(r.c) !== 4 || Number(r.n) !== 4) throw new Error(JSON.stringify(r))
  const open = (await db.query(`select count(*) n from approval_requests a join bookings b on b.id=a.booking_id where b.series_id=$1 and a.decision is null`, [sid])).rows[0].n; if (Number(open) !== 0) throw new Error('open requests left')
})
await noUser()
const q10 = await room('Q-10', cs)
mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-24T11:00:00+08:00') })
await check('provisional walk-in can be approved by the owning head (regression)', async () => {
  const b = (await walk(ids.other, 'Q-10', await tok('Q-10'), 60)).rows[0]; if (b.status !== 'provisional') throw new Error(b.status)
  await as(ids.head); await db.query('select decide_booking($1,true)', [b.id])
  const s = (await db.query('select status from bookings where id=$1', [b.id])).rows[0].status; if (s !== 'confirmed') throw new Error(s)
})

mock.timers.reset()

// reminders
await noUser()
const q11 = await room('Q-11', null)
await raw(q11, ids.fac, 'adhoc', 'confirmed', '20 minutes', '80 minutes')
await check('reminder sent once for a booking starting soon', async () => {
  const n1 = (await db.query('select send_reminders() n')).rows[0].n
  const got = (await db.query(`select count(*) n from notifications where user_id=$1 and type='reminder'`, [ids.fac])).rows[0].n
  const n2 = (await db.query('select send_reminders() n')).rows[0].n
  if (n1 < 1 || Number(got) !== 1 || n2 !== 0) throw new Error(`n1=${n1} got=${got} n2=${n2}`)
})
const q12 = await room('Q-12', cs)
await raw(q12, ids.other, 'adhoc', 'pending', '48 hours', '49 hours')
await db.query(`insert into approval_requests(booking_id,approver_id,respond_by) select id,$1,now()+interval '2 hours' from bookings where room_id=$2`, [ids.head, q12])
await check('approver reminded once as the deadline nears', async () => {
  await db.query('select send_reminders()'); await db.query('select send_reminders()')
  const n = (await db.query(`select count(*) n from notifications where user_id=$1 and type='approval_reminder'`, [ids.head])).rows[0].n; if (Number(n) !== 1) throw new Error(n)
})

// maintenance trigger, push, email prefs
const q13 = await room('Q-13', null)
await as(ids.fac); await book(q13, '2030-09-02T10:00:00+08:00', '2030-09-02T11:00:00+08:00'); await noUser()
await check('maintenance notifies owners of upcoming bookings', async () => {
  await db.query(`update rooms set under_maintenance = true where id = $1`, [q13])
  const n = (await db.query(`select count(*) n from notifications where user_id=$1 and type='room_unavailable' and payload ? 'start'`, [ids.fac])).rows[0].n; if (Number(n) !== 1) throw new Error(n)
})
await as(ids.fac)
await check('push subscription saved, then re-assigned on a shared device', async () => {
  await db.query(`select save_push_subscription('https://push.example/abc','key','auth')`)
  await as(ids.other); await db.query(`select save_push_subscription('https://push.example/abc','key2','auth2')`)
  const r = (await db.query(`select user_id, p256dh from push_subscriptions where endpoint='https://push.example/abc'`)).rows; if (r.length !== 1 || r[0].user_id !== ids.other || r[0].p256dh !== 'key2') throw new Error(JSON.stringify(r))
})
await check('email preference toggles for the caller only', async () => {
  await db.query('select set_email_notifications(false)')
  const r = (await db.query(`select id, email_notifications e from profiles where id in ($1,$2)`, [ids.other, ids.fac])).rows
  if (r.find((x) => x.id === ids.other).e !== false || r.find((x) => x.id === ids.fac).e !== true) throw new Error(JSON.stringify(r))
})

// ---------------- AI features: limits, room type, schedule import, photos ----------------
await noUser()
await check('ai usage limiter: per-minute cap, independent per kind', async () => {
  const u = ids.fac
  const r = []; for (let i = 0; i < 4; i++) r.push((await db.query(`select ai_check_and_log($1,'nlp',3,100) ok`, [u])).rows[0].ok)
  const other = (await db.query(`select ai_check_and_log($1,'photo',3,100) ok`, [u])).rows[0].ok
  if (r.join() !== 'true,true,true,false' || other !== true) throw new Error(r.join() + ' / ' + other)
})
await check('ai usage limiter: per-day cap', async () => {
  const u = ids.other; const r = []
  for (let i = 0; i < 3; i++) r.push((await db.query(`select ai_check_and_log($1,'day',100,2) ok`, [u])).rows[0].ok)
  if (r.join() !== 'true,true,false') throw new Error(r.join())
})
await check('ai usage rows are not readable by browser roles (no policy)', async () => {
  await db.exec('grant usage on schema public to authenticated; grant select on ai_usage to authenticated;')
  await as(ids.fac); await db.exec('set role authenticated')
  try { const n = (await db.query('select count(*) n from ai_usage')).rows[0].n; if (Number(n) !== 0) throw new Error('rows visible: ' + n) } finally { await db.exec('reset role') }
})

const lab = await roomX('LAB-1', { cap: 40 }); await db.query(`update rooms set room_type='laboratory' where id=$1`, [lab])
await roomX('CLS-1', { cap: 40 })
await as(ids.fac)
await check('find_rooms: room type is a hard filter', async () => {
  const j = (await db.query(`select find_rooms($1,$2,35,'{}',false,null,'laboratory') j`, [D2(14), D2(15)])).rows[0].j
  const n = names(j); if (n.join() !== 'LAB-1') throw new Error(n.join())
  if (j.results[0].room_type !== 'laboratory') throw new Error('room_type missing from result')
})
await check('find_rooms: invalid room type rejected by the table check', () => db.query(`update rooms set room_type='spaceship' where id=$1`, [lab]), 'room_type')
await check('book_recurring records source=nlp; arbitrary sources rejected', async () => {
  const nl = await roomX('NLP-1')
  const j = (await db.query(`select book_recurring($1,$2,$3,'Seminar','weekly','2030-10-14',null,false,'nlp') j`, [nl, '2030-10-07T10:00:00+08:00', '2030-10-07T11:00:00+08:00'])).rows[0].j
  const s = (await db.query(`select distinct source from bookings where series_id=$1`, [j.series_id])).rows; if (s.length !== 1 || s[0].source !== 'nlp') throw new Error(JSON.stringify(s))
  await db.query(`select book_recurring($1,$2,$3,'x','weekly','2030-10-28',null,false,'qr')`, [nl, '2030-10-21T10:00:00+08:00', '2030-10-21T11:00:00+08:00'])
}, 'invalid source')

// --- schedule import ---
await noUser()
const arts = (await db.query(`insert into departments(name) values ('Arts') returning id`)).rows[0].id
const edhead = crypto.randomUUID(); await db.query('insert into auth.users values ($1)', [edhead]); await prof(edhead, 'Eve Edhead', ed, '{dept_head,faculty}')
await db.query('update departments set head_id=$1 where id=$2', [edhead, ed])
const sem = (await db.query(`insert into academic_calendar(kind,label,start_date,end_date,level) values ('semester','Test Sem','2030-01-07','2030-01-28','college') returning id`)).rows[0].id
await db.query(`insert into academic_calendar(kind,label,start_date,end_date) values ('exam_week','Midterms','2030-01-14','2030-01-14'),('exam_week','Exams','2030-01-21','2030-01-26')`)
const sc1 = await roomX('SC-1'), sc2 = await roomX('SC-2'), sc3 = await roomX('SC-3', { owner: ed }), sc4 = await roomX('SC-4', { owner: arts })
const row = (subject, day, start, end, room_id) => ({ subject, day, start, end, room_id })
const imp = async (rows, kind = 'manual') => (await db.query(`select create_schedule_import($1,$2,$3::jsonb) j`, [kind, sem, JSON.stringify(rows)])).rows[0].j
const confirm = async (id) => (await db.query(`select confirm_schedule_import($1) j`, [id])).rows[0].j

await as(ids.fac)
await check('only a dept head can stage a schedule import', () => imp([row('X', 1, '09:00', '10:00', sc1)]), 'forbidden')
await as(ids.head)
let impA
await check('analysis: occurrences skip exam weeks', async () => {
  impA = await imp([{ ...row('CS101', 1, '09:00', '10:00', sc1), instructor: 'Fay Faculty', faculty_id: ids.fac }])
  const a = impA.analysis[0]; if (a.errors.length || a.occurrences !== 2 || a.calendar_skipped !== 2 || a.needs_approval) throw new Error(JSON.stringify(a))
})
await check('analysis: a Faculty assignment from another department is rejected', async () => {
  const j = await imp([{ ...row('Wrong dept', 1, '09:00', '10:00', sc1), instructor: 'Otto Other', faculty_id: ids.other }])
  if (!/Faculty account/.test(j.analysis[0].errors.join(' '))) throw new Error(JSON.stringify(j.analysis[0]))
})
await check('analysis: row errors are reported per row (subject, times, room, overlap, unknown room)', async () => {
  const j = await imp([row('', 1, '09:00', '10:00', sc1), row('A', 1, '11:00', '10:00', sc1), row('B', 1, '12:00', '13:00', crypto.randomUUID()),
    row('C', 2, '09:00', '11:00', sc2), row('D', 2, '10:00', '12:00', sc2), row('E', 9, '09:00', '10:00', sc1), row('F', 3, '05:00', '06:30', sc1)])
  const e = j.analysis.map((a) => a.errors.join(' | '))
  if (!/Subject/.test(e[0]) || !/after start/.test(e[1]) || !/Choose a room/.test(e[2]) || !/Overlaps row 5/.test(e[3]) || !/Overlaps row 4/.test(e[4]) || !/Day/.test(e[5]) || !/6:00 AM/.test(e[6])) throw new Error(JSON.stringify(e))
})
await check('confirm is refused while any row has errors', async () => { const j = await imp([row('', 1, '09:00', '10:00', sc1)]); await confirm(j.id) }, 'fix the highlighted rows')
await check('analysis: room owned by a department with no head is an error', async () => { const j = await imp([row('Art', 1, '09:00', '10:00', sc4)]); if (!/no head/.test(j.analysis[0].errors.join())) throw new Error(JSON.stringify(j.analysis[0])) })
await check('analysis: other department room is flagged Needs approval', async () => { const j = await imp([row('Ed', 1, '13:00', '14:00', sc3)]); if (!j.analysis[0].needs_approval || j.analysis[0].errors.length) throw new Error(JSON.stringify(j.analysis[0])) })
await check('confirm creates class reservations through book_room (source=schedule, skips exam weeks)', async () => {
  const r = await confirm(impA.id); if (r.created !== 2 || r.pending_approval !== 0 || r.calendar_skipped !== 2) throw new Error(JSON.stringify(r))
  const b = (await db.query(`select count(*) n, bool_and(kind='class') k, bool_and(source='schedule') s, bool_and(status='confirmed') c, bool_and(department_id=$2) d, bool_and(instructor_id=$3) f from bookings where room_id=$1`, [sc1, cs, ids.fac])).rows[0]
  if (Number(b.n) !== 2 || !b.k || !b.s || !b.c || !b.d || !b.f) throw new Error(JSON.stringify(b))
  const dates = (await db.query(`select (lower(time_range) at time zone 'Asia/Manila')::date::text d from bookings where room_id=$1 order by 1`, [sc1])).rows.map((x) => x.d)
  if (dates.join() !== '2030-01-07,2030-01-28') throw new Error(dates.join())
})
await check('an import cannot be confirmed twice', () => confirm(impA.id), 'already confirmed')
await check('re-importing the same slots: classes never displace classes (reported as conflicts)', async () => {
  const j = await imp([row('Dup', 1, '09:00', '10:00', sc1)]); if (j.analysis[0].conflicts !== 2 || j.analysis[0].occurrences !== 0) throw new Error(JSON.stringify(j.analysis[0]))
  const r = await confirm(j.id); if (r.created !== 0 || r.skipped.length !== 2) throw new Error(JSON.stringify(r))
})
await check('priority: a class displaces an ad hoc booking and tells its owner', async () => {
  await as(ids.other); await book(sc2, '2030-01-07T09:30:00+08:00', '2030-01-07T10:30:00+08:00')
  await as(ids.head)
  const j = await imp([row('CS102', 1, '09:00', '10:00', sc2)]); if (j.analysis[0].displaces !== 1) throw new Error(JSON.stringify(j.analysis[0]))
  const r = await confirm(j.id); if (r.displaced !== 1 || r.created !== 2) throw new Error(JSON.stringify(r))
  const st = (await db.query(`select status from bookings where room_id=$1 and kind='adhoc'`, [sc2])).rows[0].status; if (st !== 'cancelled') throw new Error(st)
  const n = (await db.query(`select count(*) n from notifications where user_id=$1 and type='bumped'`, [ids.other])).rows[0].n; if (Number(n) !== 1) throw new Error('bumped notifications ' + n)
})
let impE
await check('other department room: reservations pending, ONE approval notification for the semester', async () => {
  const before = Number((await db.query(`select count(*) n from notifications where user_id=$1 and type='approval_request'`, [edhead])).rows[0].n)
  impE = await imp([row('Ed', 1, '13:00', '14:00', sc3)])
  const r = await confirm(impE.id); if (r.created !== 2 || r.pending_approval !== 2) throw new Error(JSON.stringify(r))
  const after = Number((await db.query(`select count(*) n from notifications where user_id=$1 and type='approval_request'`, [edhead])).rows[0].n)
  if (after - before !== 1) throw new Error('notifications ' + (after - before))
})
await as(edhead)
await check('owning head approves the whole class series at once', async () => {
  await db.query(`select decide_booking((select id from bookings where room_id=$1 order by lower(time_range) limit 1), true)`, [sc3])
  const r = (await db.query(`select count(*) filter (where status='confirmed') c, count(*) n from bookings where room_id=$1`, [sc3])).rows[0]; if (Number(r.c) !== 2 || Number(r.n) !== 2) throw new Error(JSON.stringify(r))
})
await as(ids.head)
await check('cancelling an import before confirming leaves no reservations', async () => {
  const j = await imp([row('Nope', 2, '09:00', '10:00', sc1)]); await db.query('select cancel_schedule_import($1)', [j.id])
  await confirm(j.id).catch((e) => { throw e })
}, 'already cancelled')
await check('a wrong semester is rejected', () => db.query(`select create_schedule_import('manual',$1,$2::jsonb)`, [crypto.randomUUID(), JSON.stringify([row('x', 1, '09:00', '10:00', sc1)])]), 'semester')

// --- cleanliness photos ---
await noUser()
const pSh = await roomX('PH-1'), pCs = await roomX('PH-2', { owner: cs })
const ended = async (room, user, startAgo, endAgo, checkedIn = true) =>
  (await db.query(`insert into bookings(room_id,user_id,title,source,status,kind,time_range,checked_in_at) values ($1,$2,'x','form','confirmed','adhoc',tstzrange(now() - $3::interval, now() - $4::interval), ${checkedIn ? "now() - interval '3 hours'" : 'null'}) returning id`, [room, user, startAgo, endAgo])).rows[0].id
const bSh = await ended(pSh, ids.fac, '65 minutes', '5 minutes'), bCs = await ended(pCs, ids.fac, '125 minutes', '65 minutes')
await as(ids.fac)
await check('photo eligibility: own, checked-in, recently ended', async () => { const j = (await db.query('select photo_eligibility($1) j', [bSh])).rows[0].j; if (j.room_name !== 'PH-1') throw new Error(JSON.stringify(j)) })
await as(ids.other)
await check('photo eligibility: not your booking', () => db.query('select photo_eligibility($1)', [bSh]), 'forbidden')
await noUser()
const bFuture = (await db.query(`insert into bookings(room_id,user_id,title,source,status,kind,time_range,checked_in_at) values ($1,$2,'x','form','confirmed','adhoc',tstzrange(now() - interval '30 minutes', now() + interval '60 minutes'), now()) returning id`, [await roomX('PH-3'), ids.fac])).rows[0].id
const bOld = await ended(await roomX('PH-4'), ids.fac, '8 hours', '7 hours'), bNoCi = await ended(await roomX('PH-5'), ids.fac, '65 minutes', '5 minutes', false)
await as(ids.fac)
await check('photo eligibility: too early', () => db.query('select photo_eligibility($1)', [bFuture]), 'too early')
await check('photo eligibility: window closed after 6 hours', () => db.query('select photo_eligibility($1)', [bOld]), 'closed')
await check('photo eligibility: needs a check-in (no-shows have nothing to photograph)', () => db.query('select photo_eligibility($1)', [bNoCi]), 'checked in')
await noUser()
const recPhoto = (booking, user, ai, days = 60) => db.query(`select * from record_photo($1,$2,$3,$4::clean_result,'notes',false,$5)`, [user, booking, `p/${booking}.jpg`, ai, days])
let phSh, phCs
await check('record_photo (shared room, flagged): registrar and the user are notified', async () => {
  phSh = (await recPhoto(bSh, ids.fac, 'needs_attention')).rows[0]
  const reg = (await db.query(`select count(*) n from notifications where user_id=$1 and type='photo_flag'`, [ids.reg])).rows[0].n
  const usr = (await db.query(`select count(*) n from notifications where user_id=$1 and type='photo_result'`, [ids.fac])).rows[0].n
  if (Number(reg) !== 1 || Number(usr) !== 1) throw new Error(`reg=${reg} usr=${usr}`)
})
await check('record_photo (department room, unclear): owning head gets a review request, other heads do not', async () => {
  phCs = (await recPhoto(bCs, ids.fac, 'unclear')).rows[0]
  const h = (await db.query(`select count(*) n from notifications where user_id=$1 and type='photo_review'`, [ids.head])).rows[0].n
  const e = (await db.query(`select count(*) n from notifications where user_id=$1 and type in ('photo_review','photo_flag')`, [edhead])).rows[0].n
  if (Number(h) !== 1 || Number(e) !== 0) throw new Error(`head=${h} other=${e}`)
})
await check('a clean photo notifies nobody but the user', async () => {
  const b = await ended(await roomX('PH-6'), ids.fac, '65 minutes', '5 minutes'); const before = Number((await db.query(`select count(*) n from notifications where type in ('photo_flag','photo_review')`)).rows[0].n)
  await recPhoto(b, ids.fac, 'clean'); const after = Number((await db.query(`select count(*) n from notifications where type in ('photo_flag','photo_review')`)).rows[0].n); if (after !== before) throw new Error('reviewers notified for a clean photo')
})
await check('one photo per booking (database-enforced)', () => recPhoto(bSh, ids.fac, 'clean'), 'room_photos_booking_uq')
await check('retention is clamped to 30-90 days', async () => {
  const lo = await ended(await roomX('PH-7'), ids.fac, '65 minutes', '5 minutes'), hi = await ended(await roomX('PH-8'), ids.fac, '65 minutes', '5 minutes')
  const a = (await recPhoto(lo, ids.fac, 'clean', 5)).rows[0], b = (await recPhoto(hi, ids.fac, 'clean', 500)).rows[0]
  const d = (x) => Math.round((new Date(x.delete_after) - Date.now()) / 86400000)
  if (d(a) !== 30 || d(b) !== 90) throw new Error(`${d(a)} / ${d(b)}`)
})
await as(ids.fac)
await check('eligibility refuses a booking that already has a photo', () => db.query('select photo_eligibility($1)', [bSh]), 'already submitted')
await as(edhead)
await check('a head of another department cannot review a photo', () => db.query(`select review_photo($1,'clean')`, [phCs.id]), 'forbidden')
await as(ids.reg)
await check('registrar cannot review a department-owned room photo', () => db.query(`select review_photo($1,'clean')`, [phCs.id]), 'forbidden')
await check('registrar reviews a shared-room flag; human decision overrides the AI', async () => {
  await db.query(`select review_photo($1,'clean','Looks fine to me')`, [phSh.id])
  const r = (await db.query(`select ai_result, human_result, reviewed_by from room_photos where id=$1`, [phSh.id])).rows[0]
  if (r.ai_result !== 'needs_attention' || r.human_result !== 'clean' || r.reviewed_by !== ids.reg) throw new Error(JSON.stringify(r))
  const n = (await db.query(`select count(*) n from notifications where user_id=$1 and type='photo_reviewed'`, [ids.fac])).rows[0].n; if (Number(n) !== 1) throw new Error('user not told')
})
await as(ids.head)
await check('owning head reviews an unclear photo', async () => { await db.query(`select review_photo($1,'needs_attention')`, [phCs.id]); const r = (await db.query(`select human_result from room_photos where id=$1`, [phCs.id])).rows[0]; if (r.human_result !== 'needs_attention') throw new Error(r.human_result) })
await check('review only accepts clean or needs_attention', () => db.query(`select review_photo($1,'unclear')`, [phCs.id]), 'choose clean')
await as(ids.other)
await check('only the photo owner can contest', () => db.query(`select contest_photo($1,'this is not mine')`, [phCs.id]), 'forbidden')
await as(ids.fac)
await check('contest needs a real reason', () => db.query(`select contest_photo($1,'no')`, [phCs.id]), 'tell the reviewer')
await check('a clean photo cannot be contested', () => db.query(`select contest_photo($1,'it was fine already')`, [phSh.id]), 'only a flagged')
await check('contesting a flag sends it back to a human and stops it counting', async () => {
  await db.query(`select contest_photo($1,'The mess was there before I arrived')`, [phCs.id])
  const r = (await db.query(`select contested, human_result, reviewed_at from room_photos where id=$1`, [phCs.id])).rows[0]
  if (!r.contested || r.human_result !== 'unclear' || r.reviewed_at !== null) throw new Error(JSON.stringify(r))
  const n = (await db.query(`select count(*) n from notifications where user_id=$1 and type='photo_contest'`, [ids.head])).rows[0].n; if (Number(n) !== 1) throw new Error('reviewer not notified')
})
await check('a flag can be contested only once', () => db.query(`select contest_photo($1,'trying again for fun')`, [phCs.id]), 'already contested')
await check('photo visibility (RLS): owner, owning head and registrar see only what they should', async () => {
  await db.exec('grant usage on schema public to authenticated; grant select on room_photos to authenticated;')
  const seen = async (uid) => { await as(uid); await db.exec('set role authenticated'); try { return (await db.query('select id from room_photos')).rows.map((r) => r.id) } finally { await db.exec('reset role') } }
  const fac = await seen(ids.fac), other = await seen(ids.other), head = await seen(ids.head), ehead = await seen(edhead), reg = await seen(ids.reg)
  if (!fac.includes(phSh.id) || !fac.includes(phCs.id)) throw new Error('owner cannot see own photos')
  if (other.length !== 0) throw new Error('another faculty member sees photos')
  if (!head.includes(phCs.id) || head.includes(phSh.id)) throw new Error('owning head visibility wrong')
  if (ehead.length !== 0) throw new Error('other department head sees photos')
  if (!reg.includes(phSh.id) || reg.includes(phCs.id)) throw new Error('registrar visibility wrong')
})
await noUser()
await check('photo reminder is sent once, and not for booked rooms that already have a photo', async () => {
  const b = await ended(await roomX('PH-9'), ids.fac, '95 minutes', '30 minutes')
  const n1 = (await db.query('select send_photo_reminders() n')).rows[0].n, n2 = (await db.query('select send_photo_reminders() n')).rows[0].n
  const got = (await db.query(`select count(*) n from notifications where type='photo_reminder' and payload->>'booking_id' = $1`, [b])).rows[0].n
  const withPhoto = (await db.query(`select count(*) n from notifications where type='photo_reminder' and payload->>'booking_id' = $1`, [bSh])).rows[0].n
  if (n1 < 1 || n2 !== 0 || Number(got) !== 1 || Number(withPhoto) !== 0) throw new Error(`n1=${n1} n2=${n2} got=${got} withPhoto=${withPhoto}`)
})
await check('booking another department room with no head gives a clear error (not a raw constraint failure)', async () => { await as(ids.other); await book(sc4, '2030-03-04T10:00:00+08:00', '2030-03-04T11:00:00+08:00') }, 'no head assigned')

// ---------------- function access lock-down (migration 0006) ----------------
// The harness copies Supabase's default (anon + authenticated may execute every new function), so these tests catch exactly
// what an unprotected function would expose through the public API.
await noUser()
const fnRows = async () => (await db.query(`select p.proname, p.oid::regprocedure::text sig,
  has_function_privilege('anon', p.oid, 'execute') anon, has_function_privilege('authenticated', p.oid, 'execute') auth
  from pg_proc p where p.pronamespace = 'public'::regnamespace and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')`)).rows
// Every function a signed-in user may call. Adding a function means deciding here, on purpose, whether browsers may run it.
const USER_FACING = ['assistant_find_rooms','book_suggestion','my_next_booking','regenerate_venue_qr', 'venue_day', 'reserve_venue', 'cancel_venue_booking', 'admin_dashboard', 'book_recurring', 'book_room', 'can_book_now', 'can_review_room', 'cancel_booking', 'cancel_schedule_import', 'check_in',
  'confirm_schedule_import', 'contest_photo', 'create_schedule_import', 'decide_booking', 'faculty_dashboard', 'find_rooms', 'has_role', 'head_dashboard', 'my_next_class', 'join_waitlist',
  'leave_waitlist', 'photo_eligibility', 'publish_floor_plan', 'registrar_dashboard', 'review_photo', 'revoke_provisional', 'revoke_room_qr', 'room_qr_link', 'room_scan', 'room_status_now', 'save_floor_plan_draft',
  'save_push_subscription', 'set_email_notifications', 'set_avatar', 'set_full_name', 'unread_notifications', 'update_schedule_import', 'department_section_schedules',
  'admin_users', 'is_booking_approver', 'my_department', 'room_utilization', 'room_busy_blocks', 'room_day', 'analytics', 'account_analytics', 'department_operations_analytics', 'department_schedules', 'term_class_counts', 'save_import_review', 'resolve_import_issue', 'save_import_rule', 'update_import_alias', 'delete_import_alias', 'admin_save_user', 'registrar_apply_copilot_change', 'department_management_overview', 'manage_department_structure'].sort()
const asRole = async (role, uid, sql) => { await as(uid ?? ''); await db.exec(`set role ${role}`); try { return await db.query(sql) } finally { await db.exec('reset role') } }

// Partial confirm and rooms that are not needed (migration 0048).
await check('partial confirm: valid rows are reserved, rows with errors become a draft the head can fix later', async () => {
  await as(ids.head)
  const j = await imp([row('Algorithms', 3, '10:30', '11:30', sc2), row('', 3, '13:00', '14:00', sc2)])
  const r = await confirm(j.id)
  if (r.created < 1 || r.held !== 1 || !r.held_import) throw new Error(JSON.stringify(r))
  const d = (await db.query(`select status, held_from, jsonb_array_length(parsed) n from schedule_imports where id = $1`, [r.held_import])).rows[0]
  if (d.status !== 'preview' || d.held_from !== j.id || d.n !== 1) throw new Error(JSON.stringify(d))
  const b = (await db.query(`select count(*) n from bookings where title = 'Algorithms' and kind = 'class'`)).rows[0].n
  if (Number(b) !== r.created) throw new Error('bookings ' + b)
})
await check('a class marked no room needed passes, books no room and is saved as a timetable entry for its Head and linked Faculty', async () => {
  await as(ids.head)
  const j = await imp([{ ...row('Thesis Writing', 2, '09:00', '10:00', null), no_room: true, faculty_id: ids.fac }])
  const a = j.analysis[0]; if (a.errors.length || a.occurrences !== 2 || a.needs_approval) throw new Error(JSON.stringify(a))
  const r = await confirm(j.id)
  if (r.created !== 0 || r.no_room !== 2 || r.held !== 0) throw new Error(JSON.stringify(r))
  if (Number((await db.query(`select count(*) n from bookings where title = 'Thesis Writing'`)).rows[0].n) !== 0) throw new Error('a booking was made')
  const head = await asRole('authenticated', ids.head, `select count(*) n from class_sessions where title = 'Thesis Writing'`)
  const fac = await asRole('authenticated', ids.fac, `select count(*) n from class_sessions where title = 'Thesis Writing'`)
  const other = await asRole('authenticated', ids.reg, `select count(*) n from class_sessions`)
  if (Number(head.rows[0].n) !== 2 || Number(fac.rows[0].n) !== 2 || Number(other.rows[0].n) !== 0) throw new Error([head, fac, other].map((x) => x.rows[0].n).join())
})
await check('a class without a room and without the no room mark is still an error', async () => {
  await as(ids.head)
  const j = await imp([row('Algebra', 2, '11:00', '12:00', null)]); if (!/Choose a room/.test(j.analysis[0].errors.join())) throw new Error(JSON.stringify(j.analysis))
  await db.query('select cancel_schedule_import($1)', [j.id])
})
await check('class timetable entries cannot be written directly by anyone', async () => {
  let bad = false
  try { await asRole('authenticated', ids.head, `insert into class_sessions(department_id, title, time_range) select department_id, 'x', tstzrange(now(), now() + interval '1 hour') from profiles where id = '${ids.head}'`) } catch (e) { bad = /row-level security/.test(e.message) }
  if (!bad) throw new Error('a direct insert was accepted')
})

await check('avatar path and normalized name change only on the signed-in profile', async () => {
  const path = `${ids.fac}/123.jpg`
  await asRole('authenticated', ids.fac, `select set_avatar('${path}'), set_full_name('  Fay   Example  ')`)
  const profile = await asRole('authenticated', ids.fac, `select full_name, avatar_path from profiles where id = '${ids.fac}'`)
  assert.deepEqual(profile.rows, [{ full_name: 'Fay Example', avatar_path: path }])
  const other = await db.query('select full_name, avatar_path from profiles where id = $1', [ids.other])
  assert.deepEqual(other.rows, [{ full_name: 'Otto Other', avatar_path: null }])
  await asRole('authenticated', ids.fac, "select set_avatar(null), set_full_name('Fay Faculty')")
})
await check('profile rejects an avatar path belonging to another user', () =>
  asRole('authenticated', ids.fac, `select set_avatar('${ids.other}/123.jpg')`), 'invalid avatar path')
await check('profile rejects a blank display name', () =>
  asRole('authenticated', ids.fac, "select set_full_name('  ')"), '2 to 80 characters')
await check('avatar bucket is private and accepts an upload in the owner folder', async () => {
  const bucket = await db.query("select public, allowed_mime_types, file_size_limit from storage.buckets where id = 'avatars'")
  assert.deepEqual(bucket.rows[0].allowed_mime_types, ['image/jpeg'])
  assert.equal(bucket.rows[0].public, false)
  assert.equal(Number(bucket.rows[0].file_size_limit), 2097152)
  await asRole('authenticated', ids.fac, `insert into storage.objects values ('avatars','${ids.fac}/123.jpg')`)
})
await check('avatar storage rejects writes into a different user folder', () =>
  asRole('authenticated', ids.other, `insert into storage.objects values ('avatars','${ids.fac}/456.jpg')`), 'row-level security')
await check('avatar storage allows signed-in reads and only owner deletion', async () => {
  const file = `bucket_id = 'avatars' and name = '${ids.fac}/123.jpg'`
  assert.equal((await asRole('authenticated', ids.other, `select name from storage.objects where ${file}`)).rows.length, 1)
  assert.equal((await asRole('authenticated', ids.other, `delete from storage.objects where ${file} returning name`)).rows.length, 0)
  assert.equal((await asRole('authenticated', ids.fac, `delete from storage.objects where ${file} returning name`)).rows.length, 1)
})

await check('registrar can edit a venue and faculty cannot change it', async () => {
  await asRole('authenticated', ids.reg, "update venues set status='Under maintenance', location='East entrance' where id='annex-b-stage'")
  const changed = await asRole('authenticated', ids.fac, "update venues set status='Operational' where id='annex-b-stage' returning id")
  if (changed.rows.length) throw new Error('Faculty changed the status')
})
await as(ids.fac)
await check('maintenance blocks combined reservations', () => reserveVenue('Annex B','Court and stage',15,16), 'under maintenance')
await check('maintenance blocks standalone stage reservations', () => reserveVenue('Annex B','Stage',15,16), 'under maintenance')
await check('court remains bookable during stage maintenance', () => reserveVenue('Annex B','Court',15,16))
await check('timetable exposes time and venue only, including existing combined bookings', async () => {
  const result = await asRole('authenticated', ids.other, "select * from venue_day('Annex B','2030-01-01')")
  if (result.rows.length !== 3 || !result.rows.some(r => r.venue === 'Court and stage') ||
      Object.keys(result.rows[0]).sort().join(',') !== 'ends_at,starts_at,venue') throw new Error('Incorrect timetable')
})
await check('venue QR rotation invalidates both codes and preserves other venue signs', async () => {
  const read = () => db.query('select * from venue_qr_codes order by venue_id').then(r => r.rows)
  const before = await read()
  if (before.length !== 4) throw new Error('Missing venue signs')
  for (const old of before) {
    const sql = `select regenerate_venue_qr('${old.venue_id}', '${old.token}')`
    let denied = false
    try { await asRole('authenticated', ids.fac, sql) } catch (e) { denied = e.message.includes('Only registrars') }
    if (!denied) throw new Error('Faculty rotated a code')
    await asRole('authenticated', ids.reg, sql)
    let stale = false
    try { await asRole('authenticated', ids.reg, sql) } catch (e) { stale = e.message.includes('already changed') }
    if (!stale) throw new Error('Stale confirmation rotated the new sign')
    const rows = await read()
    if (rows.some(r => r.token === old.token || r.typed_code === old.typed_code)) throw new Error('Revoked code still present')
    const current = rows.find(r => r.venue_id === old.venue_id)
    if (!current || current.typed_code !== 'V:' + old.prefix + '2') throw new Error('Bad replacement sign')
  }
})
await check('anonymous visitors can run NO database function', async () => { const bad = (await fnRows()).filter((r) => r.anon).map((r) => r.sig); if (bad.length) throw new Error('anon can run: ' + bad.join(', ')) })
await check('signed-in users can run exactly the reviewed list (a new function must be classified on purpose)', async () => {
  const got = [...new Set((await fnRows()).filter((r) => r.auth).map((r) => r.proname))].sort()
  const extra = got.filter((x) => !USER_FACING.includes(x)), missing = USER_FACING.filter((x) => !got.includes(x))
  if (extra.length || missing.length) throw new Error(`unreviewed: [${extra}] missing: [${missing}]`)
})
await check('system helpers (notify, audit, stats, scheduler, walk_in, record_photo, triggers) are not runnable by signed-in users', async () => {
  for (const sql of [`select notify('${ids.fac}','x','forged')`, `select audit('forged','x',null)`, `select util_pct('{}')`, `select send_reminders()`, `select release_no_shows()`,
    `select walk_in('${ids.fac}','Q-1',null,30)`, `select ai_check_and_log('${ids.fac}','nlp',1,1)`, `select qr_token('Q-1')`]) {
    let denied = false
    try { await asRole('authenticated', ids.fac, sql) } catch (e) { denied = /permission denied/.test(e.message) }
    if (!denied) throw new Error('signed-in user could run: ' + sql)
  }
})
await check('anonymous visitors are refused even for read-only app functions', async () => {
  for (const sql of [`select room_status_now()`, `select room_scan('Q-1')`, `select faculty_dashboard()`, `select find_rooms(now(), now() + interval '1 hour')`]) {
    let denied = false
    try { await asRole('anon', null, sql) } catch (e) { denied = /permission denied/.test(e.message) }
    if (!denied) throw new Error('anonymous visitor could run: ' + sql)
  }
})
await check('signed-in users still reach the functions the app needs', async () => {
  const r = await asRole('authenticated', ids.fac, `select count(*) n from room_status_now()`); if (Number(r.rows[0].n) < 1) throw new Error('no rooms')
  const d = await asRole('authenticated', ids.fac, `select faculty_dashboard() j`); if (!d.rows[0].j.full_name) throw new Error('dashboard empty')
})
await check('only one copy of find_rooms, rank_rooms and book_recurring exists (no "ambiguous function" errors)', async () => {
  const c = {}; for (const r of await fnRows()) if (['find_rooms', 'rank_rooms', 'book_recurring'].includes(r.proname)) c[r.proname] = (c[r.proname] ?? 0) + 1
  if (JSON.stringify(c) !== JSON.stringify({ book_recurring: 1, find_rooms: 1, rank_rooms: 1 }) && !(c.find_rooms === 1 && c.rank_rooms === 1 && c.book_recurring === 1)) throw new Error(JSON.stringify(c))
})
await check('re-running 0006 removes a stale overload and keeps everything locked (idempotent)', async () => {
  await db.exec(`create function find_rooms(a timestamptz, b timestamptz, c int, d text[], e boolean, f uuid) returns jsonb language sql as $$ select '{}'::jsonb $$`)
  if ((await fnRows()).filter((r) => r.proname === 'find_rooms').length !== 2) throw new Error('test setup: stale overload not created')
  await db.exec(readFileSync('supabase/migrations/0006_lock_down_functions.sql', 'utf8'))
  const rows = await fnRows()
  if (rows.filter((r) => r.proname === 'find_rooms').length !== 1) throw new Error('stale overload remained')
  if (rows.some((r) => r.anon)) throw new Error('anon can run something after re-run')
  // Re-running 0006 put its OLD system-only list back (a real hazard: never re-run an older migration that defines lock_down_functions).
  // Restore the newest definition so the later tests see the true state.
  const latest = readFileSync('supabase/migrations/0009_campus_structure.sql', 'utf8')
  await db.exec(latest.slice(latest.indexOf('create or replace function lock_down_functions()')))
})
await check('a new function is exposed until lock_down_functions() runs, then private (the guard tests above catch a forgotten call)', async () => {
  await db.exec(`create function zz_future() returns int language sql as $$ select 1 $$`)
  const before = (await fnRows()).find((x) => x.proname === 'zz_future')
  if (!before.anon) throw new Error('expected a brand-new function to start out runnable by anon (PostgreSQL built-in default); the guard test relies on this')
  await db.exec('select lock_down_functions()')
  const after = (await fnRows()).find((x) => x.proname === 'zz_future')
  if (after.anon) throw new Error('lock_down_functions() left it runnable by anon')
  if (!after.auth) throw new Error('signed-in users should be able to run an ordinary function')
  await db.exec('drop function zz_future()')
})
await check('lock_down_functions() itself cannot be called through the API', async () => {
  let denied = false
  try { await asRole('authenticated', ids.fac, `select lock_down_functions()`) } catch (e) { denied = /permission denied/.test(e.message) }
  let deniedAnon = false
  try { await asRole('anon', null, `select lock_down_functions()`) } catch (e) { deniedAnon = /permission denied/.test(e.message) }
  if (!denied || !deniedAnon) throw new Error('lock_down_functions() is callable by a browser role')
})
await check('audit trigger still fires for a signed-in admin (trigger functions need no direct access)', async () => {
  // (no table-wide SELECT grant here: since migration 0007 signed-in users read only the safe columns, and update needs no extra grant)
  await asRole('authenticated', ids.admin, `update profiles set roles = '{faculty,registrar}' where id = '${ids.none}'`)
  const a = (await db.query(`select actor_id from audit_log where action = 'role_changed' order by id desc limit 1`)).rows[0]
  if (a?.actor_id !== ids.admin) throw new Error('no audit row for the role change: ' + JSON.stringify(a))
  await db.query(`update profiles set roles = '{faculty}' where id = $1`, [ids.none])
})
await check('maintenance trigger still fires for a signed-in registrar and notifies the booking owner', async () => {
  const rm = await roomX('LK-1'); await as(ids.fac); await book(rm, '2030-11-04T10:00:00+08:00', '2030-11-04T11:00:00+08:00')
  await db.exec('grant select, update on rooms to authenticated')
  await asRole('authenticated', ids.reg, `update rooms set under_maintenance = true where id = '${rm}'`)
  const n = (await db.query(`select count(*) n from notifications where user_id = $1 and type = 'room_unavailable' and payload->>'booking_id' is not null and created_at > now() - interval '1 minute'`, [ids.fac])).rows[0].n
  if (Number(n) < 1) throw new Error('owner not notified')
})

// ---------------- privacy: what each role may see (migration 0007) ----------------
await noUser()
const vShared = await roomX('VIS-S'), vCs = await roomX('VIS-C', { owner: cs })
const mkB = async (uid, room, day, title) => { await as(uid); return (await db.query(`select * from book_room($1,$2,$3,$4,'form')`, [room, `2031-03-${day}T09:00:00+08:00`, `2031-03-${day}T10:00:00+08:00`, title])).rows[0].id }
await mkB(ids.fac, vShared, '03', 'VIS-1')    // Fay (CS faculty), shared room
await mkB(ids.other, vShared, '04', 'VIS-2')  // Otto (Education faculty), shared room
await mkB(ids.other, vCs, '05', 'VIS-3')      // Otto in a CS-owned room -> pending, goes to Hal (CS head)
await mkB(ids.fac, vCs, '06', 'VIS-4')        // Fay in her own department's room
await noUser()
const titlesFor = async (uid) => (await asRole('authenticated', uid, `select title from bookings where title like 'VIS-%' order by title`)).rows.map((r) => r.title).join()
const namesFor = async (uid) => (await asRole('authenticated', uid, `select full_name from profiles order by full_name`)).rows.map((r) => r.full_name)

await check('bookings: Faculty see only their own', async () => { const f = await titlesFor(ids.fac), o = await titlesFor(ids.other); if (f !== 'VIS-1,VIS-4' || o !== 'VIS-2,VIS-3') throw new Error(`fac=${f} other=${o}`) })
await check('bookings: the owning Dept. Head sees requests and bookings in their rooms, not other rooms', async () => { const t = await titlesFor(ids.head); if (t !== 'VIS-3,VIS-4') throw new Error(t) })
await check('bookings: another department head sees none of them', async () => { const t = await titlesFor(edhead); if (t !== '') throw new Error(t) })
await check('bookings: the registrar sees Shared-room bookings only', async () => { const t = await titlesFor(ids.reg); if (t !== 'VIS-1,VIS-2') throw new Error(t) })
await check('bookings: an admin sees no bookings at all (admins only manage accounts)', async () => { const t = await titlesFor(ids.admin); if (t !== '') throw new Error(t) })
await check('class schedules: a Dept. Head sees their department’s classes; a faculty member sees none', async () => {
  const h = await asRole('authenticated', ids.head, `select count(*) n from bookings where kind = 'class' and department_id = '${cs}'`)
  const f = await asRole('authenticated', ids.fac, `select count(*) n from bookings where kind = 'class'`)
  if (Number(h.rows[0].n) < 1 || Number(f.rows[0].n) !== 2) throw new Error(`head=${h.rows[0].n} faculty=${f.rows[0].n}`)
})
await check('assigned Faculty can see their imported classes, while another Faculty cannot', async () => {
  const own = await asRole('authenticated', ids.fac, `select id from bookings where room_id='${sc1}' and kind='class' and instructor_id='${ids.fac}'`)
  if (own.rows.length !== 2) throw new Error(`assigned Faculty sees ${own.rows.length} classes`)
  const other = await asRole('authenticated', ids.other, `select id from bookings where room_id='${sc1}' and kind='class' and instructor_id='${ids.fac}'`)
  if (other.rows.length) throw new Error('unassigned Faculty can see classes')
})
await check('profiles: Faculty can read their own name, but not the schedule importer name', async () => { const n = await namesFor(ids.fac); if (n.join() !== 'Fay Faculty') throw new Error(n.join()) })
await check('profiles: a Dept. Head sees the people behind bookings they handle, and nobody else', async () => {
  const n = await namesFor(ids.head)
  for (const want of ['Hal Head', 'Otto Other', 'Fay Faculty']) if (!n.includes(want)) throw new Error('missing ' + want)
  for (const no of ['Ada Admin', 'Eve Edhead', 'Rhea Registrar']) if (n.includes(no)) throw new Error('can see ' + no)
})
await check('profiles: the registrar sees active Faculty candidates and Department Heads, but not unrelated staff', async () => {
  const n = await namesFor(ids.reg)
  for (const want of ['Hal Head', 'Eve Edhead', 'Fay Faculty', 'Rhea Registrar']) if (!n.includes(want)) throw new Error('missing ' + want)
  if (n.includes('Ada Admin')) throw new Error('registrar can see the admin account')
})
await check('profiles: email addresses cannot be read by any signed-in user (even their own row)', async () => {
  for (const sql of [`select email from profiles`, `select * from profiles`, `select p.email from profiles p where p.id = '${ids.fac}'`]) {
    let denied = false
    try { await asRole('authenticated', ids.fac, sql) } catch (e) { denied = /permission denied/.test(e.message) }
    if (!denied) throw new Error('email readable via: ' + sql)
  }
  const ok = await asRole('authenticated', ids.fac, `select id, full_name, roles, department_id, active from profiles`); if (ok.rows.length !== 1) throw new Error('own safe columns unreadable')
})
await check('admin_users(): only the admin can list accounts with emails', async () => {
  await db.query(`update profiles set email = lower(replace(full_name, ' ', '.')) || '@school.test' where email is null`) // fixtures had none
  const a = await asRole('authenticated', ids.admin, `select email from admin_users()`)
  if (a.rows.length < 6 || a.rows.some((r) => r.email == null)) throw new Error('admin list incomplete: ' + a.rows.length)
  let denied = false
  try { await asRole('authenticated', ids.fac, `select * from admin_users()`) } catch (e) { denied = /forbidden/.test(e.message) }
  if (!denied) throw new Error('a faculty member could list all accounts')
  let anonDenied = false
  try { await asRole('anon', null, `select * from admin_users()`) } catch (e) { anonDenied = /permission denied/.test(e.message) }
  if (!anonDenied) throw new Error('anonymous visitor could call admin_users()')
})
await check('the approvals screen query still works: an approver sees the requester’s NAME for a pending request', async () => {
  const r = await asRole('authenticated', ids.head, `select b.title, p.full_name from approval_requests a join bookings b on b.id = a.booking_id join profiles p on p.id = b.user_id where a.decision is null and b.title = 'VIS-3'`)
  if (r.rows.length !== 1 || r.rows[0].full_name !== 'Otto Other') throw new Error(JSON.stringify(r.rows))
})
await check('the photo review screen query still works: a reviewer sees the photo author’s name', async () => {
  const r = await asRole('authenticated', ids.head, `select p.full_name from room_photos ph join profiles p on p.id = ph.user_id where ph.id = '${phCs.id}'`)
  if (r.rows.length !== 1 || r.rows[0].full_name !== 'Fay Faculty') throw new Error(JSON.stringify(r.rows))
})
await check('anonymous visitors can read nothing from any table', async () => {
  const tables = (await db.query(`select tablename from pg_tables where schemaname = 'public'`)).rows.map((r) => r.tablename)
  const leaks = []
  for (const t of tables) {
    try { const r = await asRole('anon', null, `select count(*) n from ${t}`); if (Number(r.rows[0].n) > 0) leaks.push(t) } catch (e) { if (!/permission denied/.test(e.message)) throw e }
  }
  if (leaks.length) throw new Error('anon can read: ' + leaks.join(', '))
})
await check('audit log: admin sees account events only, registrar sees the rest, others see nothing', async () => {
  const ent = async (uid) => (await asRole('authenticated', uid, `select distinct entity from audit_log`)).rows.map((r) => r.entity).sort().join()
  const a = await ent(ids.admin), r = await ent(ids.reg), f = await ent(ids.fac)
  if (a !== 'profile') throw new Error('admin sees: ' + a)
  if (!r || r.split(',').includes('profile')) throw new Error('registrar sees: ' + r)
  if (f !== '') throw new Error('faculty sees: ' + f)
})

// ---------------- temporary passwords (migration 0008) ----------------
await noUser()
const tina = crypto.randomUUID(); await db.query('insert into auth.users values ($1)', [tina])
await db.query(`insert into profiles(id, full_name, department_id, roles, must_change_password) values ($1, 'Temp Tina', $2, '{faculty}', true)`, [tina, cs])
const tinaRoom = await roomX('TMP-1')
await check('while a temporary password is in use, role checks answer "no" (server-side lock)', async () => {
  const r = await asRole('authenticated', tina, `select has_role('faculty') f, can_book_now() b`)
  if (r.rows[0].f !== false || r.rows[0].b !== false) throw new Error(JSON.stringify(r.rows[0]))
})
await check('while a temporary password is in use, booking is refused with a clear reason', async () => { await as(tina); await book(tinaRoom, '2031-04-01T09:00:00+08:00', '2031-04-01T10:00:00+08:00') }, 'choose your own password')
await check('while a temporary password is in use, searching and role-gated screens are refused too', async () => {
  let a = false, b = false
  try { await asRole('authenticated', tina, `select find_rooms(now() + interval '1 day', now() + interval '1 day 1 hour')`) } catch (e) { a = /cannot book/.test(e.message) }
  await db.query(`update profiles set must_change_password = true, roles = '{dept_head,faculty}' where id = $1`, [tina])
  try { await asRole('authenticated', tina, `select head_dashboard()`) } catch (e) { b = /forbidden/.test(e.message) }
  if (!a || !b) throw new Error(`find_rooms refused=${a} head_dashboard refused=${b}`)
  await db.query(`update profiles set roles = '{faculty}' where id = $1`, [tina])
})
await check('a QR walk-in (server path) is refused for a temporary password too', async () => { await noUser(); await walk(tina, 'TMP1', null, 30) }, 'choose your own password')
await check('an admin who still has a temporary password cannot use admin powers', async () => {
  const adm = crypto.randomUUID(); await db.query('insert into auth.users values ($1)', [adm])
  await db.query(`insert into profiles(id, full_name, roles, must_change_password) values ($1, 'Temp Admin', '{admin}', true)`, [adm])
  let denied = false
  try { await asRole('authenticated', adm, `select * from admin_users()`) } catch (e) { denied = /forbidden/.test(e.message) }
  if (!denied) throw new Error('flagged admin could list accounts')
})
await check('the flag is visible to its owner, so the app can show the "choose a password" screen', async () => {
  const r = await asRole('authenticated', tina, `select must_change_password from profiles where id = '${tina}'`)
  if (r.rows.length !== 1 || r.rows[0].must_change_password !== true) throw new Error(JSON.stringify(r.rows))
})
await check('a user cannot clear their own flag (no policy, no function)', async () => {
  await asRole('authenticated', tina, `update profiles set must_change_password = false where id = '${tina}'`)
  const f = (await db.query(`select must_change_password from profiles where id = $1`, [tina])).rows[0].must_change_password
  if (f !== true) throw new Error('flag was cleared by the user')
  const fns = (await fnRows()).filter((r) => /password/i.test(r.proname) && r.auth); if (fns.length) throw new Error('a browser-callable password function exists: ' + fns.map((x) => x.proname))
})
await check('once the server clears the flag (after a real password change), the account works normally', async () => {
  await db.query(`update profiles set must_change_password = false where id = $1`, [tina]) // what the change-password function does
  const r = await asRole('authenticated', tina, `select has_role('faculty') f, can_book_now() b`)
  if (!r.rows[0].f || !r.rows[0].b) throw new Error(JSON.stringify(r.rows[0]))
  await as(tina); await book(tinaRoom, '2031-04-01T09:00:00+08:00', '2031-04-01T10:00:00+08:00')
})

// ---------------- campus structure (migration 0009): buildings, floors, room status and designation ----------------
await noUser()
const newBuilding = async (name, extra = '') => (await db.query(`insert into buildings(name${extra ? ', ' + extra.split('=')[0] : ''}) values ($1${extra ? ', ' + extra.split('=')[1] : ''}) returning id, code`, [name])).rows[0]
const roomFor = async (id) => (await db.query(`select * from rooms where id = $1`, [id])).rows[0]

await check('buildings: a code is made from the name when none is given, and stays unique', async () => {
  const a = await newBuilding('Library Wing'), b = await newBuilding('Library Annex')
  if (a.code !== 'LIBR') throw new Error('first code ' + a.code)
  if (b.code === a.code || !/^LIB[0-9]$/.test(b.code)) throw new Error('second code ' + b.code)
})
await check('buildings: codes must be upper-case letters, digits or dashes; hours must make sense', async () => {
  for (const [sql, re] of [[`insert into buildings(name, code) values ('X1', 'bad code!')`, /buildings_code_ok/], [`insert into buildings(name, code) values ('X2', 'lower')`, /buildings_code_ok/],
    [`insert into buildings(name, opens_at, closes_at) values ('X3', '12:00', '08:00')`, /buildings_hours_ok/], [`insert into buildings(name, purpose) values ('X4', 'casino')`, /purpose/], [`insert into buildings(name, status) values ('X5', 'haunted')`, /status/]]) {
    let ok = false; try { await db.exec(sql) } catch (e) { ok = re.test(e.message) }
    if (!ok) throw new Error('accepted: ' + sql)
  }
})
await check('floors: created automatically from a room, named by level, and the room follows its floor', async () => {
  const b = await newBuilding('Science Block'); const r = (await db.query(`insert into rooms(code,short_code,name,building_id,capacity,floor,designation) values ('SB-301','SB301','Lab',$1,30,3,'shared') returning id`, [b.id])).rows[0].id
  const f = (await db.query(`select f.name, f.level from rooms r join floors f on f.id = r.floor_id where r.id = $1`, [r])).rows[0]
  if (f.name !== 'Third Floor' || f.level !== 3) throw new Error(JSON.stringify(f))
  const g = await db.query(`insert into floors(building_id, level, name) values ($1, 7, 'Roof Deck') returning id`, [b.id]); await db.query(`update rooms set floor_id = $1 where id = $2`, [g.rows[0].id, r])
  if ((await roomFor(r)).floor !== 7) throw new Error('rooms.floor did not follow floor_id')
})
await check('floors: a room cannot sit on another building’s floor; names and levels are unique per building', async () => {
  const b1 = await newBuilding('Gym One'), b2 = await newBuilding('Gym Two')
  const f2 = (await db.query(`insert into floors(building_id, level, name) values ($1, 1, 'Ground Floor') returning id`, [b2.id])).rows[0].id
  let mismatch = false; try { await db.query(`insert into rooms(code,short_code,name,building_id,capacity,floor,floor_id,designation) values ('GY-1','GY1','x',$1,10,1,$2,'shared')`, [b1.id, f2]) } catch (e) { mismatch = /different building/.test(e.message) }
  let dup = false; try { await db.query(`insert into floors(building_id, level, name) values ($1, 2, 'Ground Floor')`, [b2.id]) } catch (e) { dup = /floors_building_id_name_key/.test(e.message) }
  let dupLevel = false; try { await db.query(`insert into floors(building_id, level, name) values ($1, 1, 'Other')`, [b2.id]) } catch (e) { dupLevel = /floors_building_id_level_key/.test(e.message) }
  if (!mismatch || !dup || !dupLevel) throw new Error(`mismatch=${mismatch} dupName=${dup} dupLevel=${dupLevel}`)
})
await check('floors: a floor with rooms cannot be deleted; an empty one can', async () => {
  const b = await newBuilding('Dorm'); const f = (await db.query(`insert into floors(building_id, level, name) values ($1, 1, 'Ground Floor') returning id`, [b.id])).rows[0].id
  await db.query(`insert into rooms(code,short_code,name,building_id,capacity,floor_id,designation) values ('DM-1','DM1','x',$1,10,$2,'shared')`, [b.id, f])
  let blocked = false; try { await db.query(`delete from floors where id = $1`, [f]) } catch (e) { blocked = /foreign key constraint/.test(e.message) }
  const empty = (await db.query(`insert into floors(building_id, level, name) values ($1, 2, 'Second Floor') returning id`, [b.id])).rows[0].id; await db.query(`delete from floors where id = $1`, [empty])
  if (!blocked) throw new Error('a floor with a room was deleted')
})
await check('floors: only the registrar can add, rename or delete floors', async () => {
  const b = await newBuilding('Chapel')
  await asRole('authenticated', ids.reg, `insert into floors(building_id, level, name) values ('${b.id}', 1, 'Ground Floor')`)
  const n = (await db.query(`select count(*) n from floors where building_id = $1`, [b.id])).rows[0].n; if (Number(n) !== 1) throw new Error('registrar could not add a floor')
  let denied = false; try { await asRole('authenticated', ids.fac, `insert into floors(building_id, level, name) values ('${b.id}', 2, 'Hacked')`) } catch (e) { denied = /row-level security/.test(e.message) }
  await asRole('authenticated', ids.fac, `update floors set name = 'Renamed' where building_id = '${b.id}'`)
  const name = (await db.query(`select name from floors where building_id = $1 and level = 1`, [b.id])).rows[0].name
  if (!denied || name !== 'Ground Floor') throw new Error(`insert denied=${denied}, name now "${name}"`)
})
await check('rooms: a short typed code is generated, unique and different from the room number', async () => {
  const b = await newBuilding('Canteen'); const codes = new Set()
  for (let i = 1; i <= 6; i++) { const r = (await db.query(`insert into rooms(code,name,building_id,capacity,floor,designation) values ($1,'x',$2,10,1,'shared') returning code, short_code`, ['CN-' + i, b.id])).rows[0]; if (!/^[A-HJ-NP-Z2-9]{5}$/.test(r.short_code) || r.short_code === r.code) throw new Error('bad short code ' + r.short_code); codes.add(r.short_code) }
  if (codes.size !== 6) throw new Error('duplicate short codes')
})
await check('designation: a department room needs an owner; shared and unassigned rooms cannot have one', async () => {
  const b = await newBuilding('Admin Hall')
  for (const [des, owner, re] of [['department', null, /rooms_designation_owner/], ['shared', cs, /rooms_designation_owner/], ['unassigned', cs, /rooms_designation_owner/]]) {
    let ok = false; try { await db.query(`insert into rooms(code,name,building_id,capacity,floor,designation,owner_department_id) values ($1,'x',$2,10,1,$3,$4)`, ['AH-' + des.toUpperCase(), b.id, des, owner]) } catch (e) { ok = re.test(e.message) }
    if (!ok) throw new Error(`accepted ${des} with owner ${owner}`)
  }
})
let freshRoom
await check('UNASSIGNED: a new room starts unassigned, is not open for booking, is not offered in search, and shows as unavailable', async () => {
  const b = await newBuilding('Annex Two'); freshRoom = (await db.query(`insert into rooms(code,name,building_id,capacity,floor) values ('AX-1','Fresh room',$1,40,1) returning id`, [b.id])).rows[0].id
  const r = await roomFor(freshRoom); if (r.designation !== 'unassigned' || r.under_maintenance !== true || r.status !== 'available') throw new Error(JSON.stringify([r.designation, r.under_maintenance, r.status]))
  await as(ids.fac)
  let refused = false; try { await book(freshRoom, '2031-05-05T09:00:00+08:00', '2031-05-05T10:00:00+08:00') } catch (e) { refused = /no department designation/.test(e.message) }
  const found = (await db.query(`select find_rooms($1,$2,35) j`, ['2031-05-05T09:00:00+08:00', '2031-05-05T10:00:00+08:00'])).rows[0].j
  const listed = (await db.query(`select status from room_status_now() where room_id = $1`, [freshRoom])).rows[0]
  if (!refused) throw new Error('booking was not refused'); if (names(found).includes('AX-1')) throw new Error('offered in search'); if (listed?.status !== 'unavailable') throw new Error('status ' + listed?.status)
})
await check('designating the room as Shared opens it for booking; making it unassigned again closes it', async () => {
  await noUser(); await db.query(`update rooms set designation = 'shared' where id = $1`, [freshRoom])
  if ((await roomFor(freshRoom)).under_maintenance !== false) throw new Error('still closed after designation')
  await as(ids.fac); await book(freshRoom, '2031-05-06T09:00:00+08:00', '2031-05-06T10:00:00+08:00')
  await noUser(); await db.query(`update rooms set designation = 'unassigned' where id = $1`, [freshRoom])
  await as(ids.fac); let again = false; try { await book(freshRoom, '2031-05-07T09:00:00+08:00', '2031-05-07T10:00:00+08:00') } catch (e) { again = /no department designation/.test(e.message) }
  if (!again) throw new Error('closed room accepted a booking')
})
await check('designating as a department opens it, and other departments then need that head’s approval', async () => {
  await noUser(); await db.query(`update rooms set designation = 'department', owner_department_id = $2 where id = $1`, [freshRoom, cs])
  await as(ids.other); const b = (await book(freshRoom, '2031-05-08T09:00:00+08:00', '2031-05-08T10:00:00+08:00')).rows[0]
  if (b.status !== 'pending') throw new Error('expected pending, got ' + b.status)
})
await check('status: available, maintenance and unavailable stay in step with under_maintenance, with the right refusal for each', async () => {
  const b = await newBuilding('Workshop'); const r = (await db.query(`insert into rooms(code,name,building_id,capacity,floor,designation) values ('WS-1','x',$1,20,1,'shared') returning id`, [b.id])).rows[0].id
  const st = async () => { const x = await roomFor(r); return `${x.status}/${x.under_maintenance}` }
  if ((await st()) !== 'available/false') throw new Error('start ' + await st())
  await db.query(`update rooms set status = 'maintenance' where id = $1`, [r]); if ((await st()) !== 'maintenance/true') throw new Error('maintenance ' + await st())
  await as(ids.fac); let m = false; try { await book(r, '2031-05-09T09:00:00+08:00', '2031-05-09T10:00:00+08:00') } catch (e) { m = /under maintenance/.test(e.message) }
  await noUser(); await db.query(`update rooms set status = 'unavailable' where id = $1`, [r])
  await as(ids.fac); let u = false; try { await book(r, '2031-05-09T09:00:00+08:00', '2031-05-09T10:00:00+08:00') } catch (e) { u = /currently unavailable/.test(e.message) }
  await noUser(); await db.query(`update rooms set status = 'available' where id = $1`, [r]); if ((await st()) !== 'available/false') throw new Error('reopened ' + await st())
  await db.query(`update rooms set under_maintenance = true where id = $1`, [r]); if ((await st()) !== 'maintenance/true') throw new Error('legacy toggle ' + await st())
  if (!m || !u) throw new Error(`maintenance refused=${m} unavailable refused=${u}`)
})
await check('closing a room (via status) tells the owners of its upcoming bookings', async () => {
  const b = await newBuilding('Studio'); const r = (await db.query(`insert into rooms(code,name,building_id,capacity,floor,designation) values ('ST-1','x',$1,20,1,'shared') returning id`, [b.id])).rows[0].id
  await as(ids.fac); await book(r, '2031-06-02T09:00:00+08:00', '2031-06-02T10:00:00+08:00'); await noUser()
  const before = Number((await db.query(`select count(*) n from notifications where user_id = $1 and type = 'room_unavailable'`, [ids.fac])).rows[0].n)
  await asRole('authenticated', ids.reg, `update rooms set status = 'unavailable' where id = '${r}'`)
  const after = Number((await db.query(`select count(*) n from notifications where user_id = $1 and type = 'room_unavailable'`, [ids.fac])).rows[0].n)
  if (after !== before + 1) throw new Error(`notifications ${before} -> ${after}`)
})
await check('archiving a room (active = false) removes it from search and the free list and refuses bookings', async () => {
  const b = await newBuilding('Old Wing'); const r = (await db.query(`insert into rooms(code,name,building_id,capacity,floor,designation) values ('OW-1','Old room',$1,45,1,'shared') returning id`, [b.id])).rows[0].id
  await db.query(`update rooms set active = false where id = $1`, [r]); await as(ids.fac)
  const found = (await db.query(`select find_rooms($1,$2,40) j`, ['2031-06-03T09:00:00+08:00', '2031-06-03T10:00:00+08:00'])).rows[0].j
  const listed = (await db.query(`select count(*) n from room_status_now() where room_id = $1`, [r])).rows[0].n
  let refused = false; try { await book(r, '2031-06-03T09:00:00+08:00', '2031-06-03T10:00:00+08:00') } catch (e) { refused = /room not found/.test(e.message) }
  if (names(found).includes('OW-1') || Number(listed) !== 0 || !refused) throw new Error(`searchable=${names(found).includes('OW-1')} listed=${listed} refused=${refused}`)
})
await check('utilization is measured against the building’s own opening hours', async () => {
  await noUser()
  const short = await newBuilding('Short Hours Hall'); await db.query(`update buildings set opens_at = '08:00', closes_at = '12:00' where id = $1`, [short.id])   // 240 minutes a day
  const long = await newBuilding('Long Hours Hall')                                                                                                         // default 07:00-19:00 = 720 minutes a day
  const mk = async (b, code) => (await db.query(`insert into rooms(code,name,building_id,capacity,floor,designation) values ($1,'x',$2,20,1,'shared') returning id`, [code, b.id])).rows[0].id
  const rs = await mk(short, 'UT-S1'), rl = await mk(long, 'UT-L1')
  for (const r of [rs, rl]) await db.query(`insert into bookings(room_id,user_id,title,source,status,kind,time_range) values ($1,$2,'u','form','confirmed','adhoc',tstzrange(now() - interval '3 days 5 hours', now() - interval '3 days 1 hour'))`, [r, ids.fac]) // 240 booked minutes
  const u = async (r) => Number((await db.query(`select util_pct(array[$1::uuid]) n`, [r])).rows[0].n)
  const a = await u(rs), b = await u(rl)   // 240/(240*30) = 3%   vs   240/(720*30) = 1%
  if (a !== 3 || b !== 1) throw new Error(`short=${a}% long=${b}% (expected 3% and 1%)`)
})
await check('room_utilization(): registrar only; anonymous visitors refused', async () => {
  const r = await asRole('authenticated', ids.reg, `select count(*) n from room_utilization()`); if (Number(r.rows[0].n) < 1) throw new Error('no rows for the registrar')
  let f = false; try { await asRole('authenticated', ids.fac, `select * from room_utilization()`) } catch (e) { f = /forbidden/.test(e.message) }
  let a = false; try { await asRole('anon', null, `select * from room_utilization()`) } catch (e) { a = /permission denied/.test(e.message) }
  if (!f || !a) throw new Error(`faculty refused=${f} anon refused=${a}`)
})
await check('room timetable: the registrar gets busy blocks only (no names or titles); others are refused', async () => {
  const b = await newBuilding('Timetable Hall'); const r = (await db.query(`insert into rooms(code,name,building_id,capacity,floor,owner_department_id,designation) values ('TT-1','x',$1,20,1,$2,'department') returning id`, [b.id, cs])).rows[0].id
  await as(ids.head); await book(r, '2031-07-07T09:00:00+08:00', '2031-07-07T10:00:00+08:00'); await noUser()
  const blocks = await asRole('authenticated', ids.reg, `select * from room_busy_blocks('${r}', '2031-07-01T00:00:00+08:00', '2031-07-31T00:00:00+08:00')`)
  if (blocks.rows.length !== 1) throw new Error('expected 1 block, got ' + blocks.rows.length)
  if (Object.keys(blocks.rows[0]).sort().join() !== 'ends,kind,starts,status') throw new Error('extra columns: ' + Object.keys(blocks.rows[0]))
  // the registrar cannot read this department room's booking row directly (privacy), yet can see it is busy
  const direct = await asRole('authenticated', ids.reg, `select count(*) n from bookings where room_id = '${r}'`); if (Number(direct.rows[0].n) !== 0) throw new Error('registrar can read the booking row')
  for (const [role, uid] of [['authenticated', ids.fac], ['authenticated', ids.head], ['anon', null]]) {
    let denied = false; try { await asRole(role, uid, `select * from room_busy_blocks('${r}', now(), now() + interval '1 day')`) } catch (e) { denied = /forbidden|permission denied/.test(e.message) }
    if (!denied) throw new Error(`${role} ${uid ?? ''} was allowed`)
  }
  let range = false; try { await asRole('authenticated', ids.reg, `select * from room_busy_blocks('${r}', now(), now() + interval '90 days')`) } catch (e) { range = /invalid range/.test(e.message) }
  if (!range) throw new Error('an oversize range was accepted')
})
await check('floor plans: building dimensions and calibrated scales are range-checked and saved by the Registrar', async () => {
  const floorId = (await db.query('select floor_id from rooms where id=$1', [csRoom])).rows[0].floor_id
  await as(ids.reg)
  await db.query('update buildings set width_m=24.5,length_m=42 where id=$1', [bld])
  const dimensions = (await db.query('select width_m,length_m from buildings where id=$1', [bld])).rows[0]
  if (Number(dimensions.width_m) !== 24.5 || Number(dimensions.length_m) !== 42) throw new Error(JSON.stringify(dimensions))
  let pairRejected = false
  try { await db.query('update buildings set length_m=null where id=$1', [bld]) } catch (error) { pairRejected = /buildings_dimensions_pair/.test(error.message) }
  if (!pairRejected) throw new Error('allowed only one building dimension')
  await db.query('select save_floor_plan_draft($1,\'[]\'::jsonb,null,.0245,.07)', [floorId])
  const scale = (await db.query('select scale_x_m_per_unit,scale_y_m_per_unit from floor_plan_drafts where floor_id=$1', [floorId])).rows[0]
  if (Number(scale.scale_x_m_per_unit) !== .0245 || Number(scale.scale_y_m_per_unit) !== .07) throw new Error(JSON.stringify(scale))
  let badScaleRejected = false
  try { await db.query('select save_floor_plan_draft($1,\'[]\'::jsonb,null,0,.07)', [floorId]) } catch (error) { badScaleRejected = /Plan scale/.test(error.message) }
  if (!badScaleRejected) throw new Error('accepted invalid floor-plan scale')
  let facultyDenied = false
  try { await asRole('authenticated', ids.fac, `select save_floor_plan_draft('${floorId}','[]'::jsonb,null,.0245,.07)`) } catch (error) { facultyDenied = /registrar only/.test(error.message) }
  if (!facultyDenied) throw new Error('Faculty saved a floor-plan scale')
})
await check('floor plans: storage rooms and offices save as named non-bookable features', async () => {
  const floorId = (await db.query('select floor_id from rooms where id=$1', [csRoom])).rows[0].floor_id
  await as(ids.reg)
  const before = Number((await db.query('select count(*) n from rooms')).rows[0].n)
  const layout = [
    { id: 'fp-storage-test', kind: 'feature', feature: 'storage', label: 'Storage room', x: 20, y: 20, w: 120, h: 80, rotation: 0 },
    { id: 'fp-office-test', kind: 'feature', feature: 'office', label: 'Registrar office', x: 160, y: 20, w: 120, h: 80, rotation: 0 },
  ]
  await db.query('select save_floor_plan_draft($1,$2::jsonb,null,null,null)', [floorId, JSON.stringify(layout)])
  const saved = (await db.query('select layout from floor_plan_drafts where floor_id=$1', [floorId])).rows[0].layout
  if (saved.length !== 2 || saved[0].feature !== 'storage' || saved[1].label !== 'Registrar office') throw new Error(JSON.stringify(saved))
  if (Number((await db.query('select count(*) n from rooms')).rows[0].n) !== before) throw new Error('Non-bookable spaces created catalog rooms')
  let unnamedRejected = false
  try { await db.query(`select save_floor_plan_draft($1,'[{"id":"fp-empty-space","kind":"feature","feature":"office","label":"","x":20,"y":20,"w":120,"h":80,"rotation":0}]'::jsonb,null,null,null)`, [floorId]) } catch (error) { unnamedRejected = /need a name/.test(error.message) }
  if (!unnamedRejected) throw new Error('Accepted an unnamed office')
})
await check('internal helpers (_building_code, _floor_name) cannot be called by browsers', async () => {
  for (const sql of [`select _building_code('x', null)`, `select _floor_name(2)`]) {
    let denied = false; try { await asRole('authenticated', ids.fac, sql) } catch (e) { denied = /permission denied/.test(e.message) }
    if (!denied) throw new Error('callable: ' + sql)
  }
})
await check('UPGRADE: a database with old-style rooms is migrated without changing how any room behaves', async () => {
  const old = new PGlite({ extensions: { btree_gist, pgcrypto } })
  await old.exec(`create extension if not exists pgcrypto; create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true),'')::uuid $$; create role authenticated; create role anon; create role service_role;
    grant usage on schema public to anon, authenticated; alter default privileges in schema public grant execute on functions to anon, authenticated; alter default privileges in schema public grant all on tables to anon, authenticated;`)
  for (const f of ['0001_core', '0002_qr_walkin', '0003_dashboards_admin', '0004_find_waitlist_recurrence_notify', '0005_ai_features', '0006_lock_down_functions', '0007_privacy', '0008_credentials']) await old.exec(readFileSync(`supabase/migrations/${f}.sql`, 'utf8'))
  const d = (await old.query(`insert into departments(name) values ('CS') returning id`)).rows[0].id
  const mb = (await old.query(`insert into buildings(name) values ('Main Building') returning id`)).rows[0].id, ab = (await old.query(`insert into buildings(name) values ('Main Hall') returning id`)).rows[0].id
  await old.query(`insert into rooms(code,short_code,name,building_id,capacity,floor,owner_department_id) values ('R1','RR1','Shared room',$1,30,1,null), ('R2','RR2','CS room',$1,30,2,$2), ('R3','RR3','Closed room',$3,30,2,null)`, [mb, d, ab])
  await old.query(`update rooms set under_maintenance = true where code = 'R3'`)
  await old.exec(readFileSync('supabase/migrations/0009_campus_structure.sql', 'utf8'))
  const rows = (await old.query(`select r.code, r.designation, r.status, r.under_maintenance, f.name as floor, b.code as bcode from rooms r join floors f on f.id = r.floor_id join buildings b on b.id = r.building_id order by r.code`)).rows
  const want = [['R1', 'shared', 'available', false, 'Ground Floor'], ['R2', 'department', 'available', false, 'Second Floor'], ['R3', 'shared', 'maintenance', true, 'Second Floor']]
  rows.forEach((x, i) => { if ([x.code, x.designation, x.status, x.under_maintenance, x.floor].join() !== want[i].join()) throw new Error('migrated wrongly: ' + JSON.stringify(x)) })
  const codes = (await old.query(`select code from buildings order by code`)).rows.map((x) => x.code)
  if (new Set(codes).size !== 2 || !codes.includes('MAIN')) throw new Error('building codes ' + codes)
})

await check('analytics(): campus scope for registrar and admin; faculty and anon refused; no personal names in the output', async () => {
  const q = (scope) => `select analytics(current_date - 30, current_date, '${scope}') a`
  const reg = (await asRole('authenticated', ids.reg, q('campus'))).rows[0].a
  const adm = (await asRole('authenticated', ids.admin, q('campus'))).rows[0].a
  if (reg.scope !== 'campus' || adm.rooms !== reg.rooms) throw new Error('campus scope mismatch')
  if (reg.heatmap.length !== 7 || reg.heatmap[0].length !== 24) throw new Error('heatmap shape')
  const text = JSON.stringify(reg)
  for (const n of ['Ada Admin', 'Hal Head', 'Fay Faculty', 'Otto Other', 'Rhea Registrar']) if (text.includes(n)) throw new Error('leaked name ' + n)
  for (const [role, uid] of [['authenticated', ids.fac], ['authenticated', ids.head], ['anon', null]]) {
    let denied = false; try { await asRole(role, uid, q('campus')) } catch (e) { denied = /forbidden|permission denied/.test(e.message) }
    if (!denied) throw new Error(`${role} ${uid ?? ''} got campus analytics`)
  }
})
await check("analytics(): department scope is the head's own rooms only; others refused", async () => {
  const dep = (await asRole('authenticated', ids.head, `select analytics(current_date - 30, current_date, 'department', '${ed}') a`)).rows[0].a
  const own = Number((await db.query(`select count(*) n from rooms where active and owner_department_id = $1`, [cs])).rows[0].n)
  if (dep.rooms !== own) throw new Error(`head saw ${dep.rooms} rooms, own department has ${own} (department parameter must be ignored)`)
  if (!Array.isArray(dep.demand_by_department) || dep.approvals_by_department !== null) throw new Error('department-only fields wrong')
  for (const uid of [ids.fac, ids.reg, ids.admin]) {
    let denied = false; try { await asRole('authenticated', uid, `select analytics(current_date - 30, current_date, 'department')`) } catch (e) { denied = /forbidden/.test(e.message) }
    if (!denied) throw new Error('non-head got department analytics')
  }
})
await check('department_operations_analytics(): Head sees only own department Faculty and class activity', async () => {
  const before = (await asRole('authenticated', ids.head, `select department_operations_analytics(current_date - 7, current_date) a`)).rows[0].a
  await db.query(`insert into bookings(room_id,user_id,department_id,instructor_id,title,source,status,kind,time_range) values
    ($5,$2,$3,$4,'Test class','schedule','completed','class',tstzrange(now() - interval '2 days', now() - interval '2 days' + interval '1 hour','[)')),
    ($1,$6,$7,$8,'Other department class','schedule','completed','class',tstzrange(now() - interval '2 days', now() - interval '2 days' + interval '1 hour','[)')),
    ($5,$4,$3,null,'Faculty booking','form','completed','adhoc',tstzrange(now() - interval '2 days', now() - interval '2 days' + interval '2 hours','[)'))`,
    [shared, ids.head, cs, ids.fac, csRoom, ids.head, ed, ids.other])
  const data = (await asRole('authenticated', ids.head, `select department_operations_analytics(current_date - 7, current_date) a`)).rows[0].a
  const fay = data.faculty.find(x => x.id === ids.fac), beforeFay = before.faculty.find(x => x.id === ids.fac)
  const room = data.rooms.find(x => x.id === csRoom), beforeRoom = before.rooms.find(x => x.id === csRoom)
  if (data.department !== 'CS' || data.faculty_count < 2 || data.active_count < 2) throw new Error(JSON.stringify(data))
  if (!fay || fay.name !== 'Fay Faculty' || fay.bookings !== beforeFay.bookings + 1 || fay.classes !== beforeFay.classes + 1 || fay.booked_hours !== beforeFay.booked_hours + 3) throw new Error(JSON.stringify(fay))
  if (!room || !beforeRoom || room.class_hours !== beforeRoom.class_hours + 1 || room.other_hours !== beforeRoom.other_hours + 2 || room.bookings !== beforeRoom.bookings + 2) throw new Error(JSON.stringify(room))
  const dayChanges = data.schedule.by_day.map((x, i) => x.classes - before.schedule.by_day[i].classes)
  if (JSON.stringify(data).includes('Otto Other') || data.schedule.confirmed_classes !== before.schedule.confirmed_classes + 1 || data.schedule.by_day.length !== 7 || dayChanges.reduce((a, n) => a + n, 0) !== 1 || dayChanges.filter(n => n !== 0).length !== 1) throw new Error(JSON.stringify(data))
  for (const uid of [ids.fac, ids.reg, ids.admin]) {
    let denied = false; try { await asRole('authenticated', uid, `select department_operations_analytics(current_date - 7, current_date)`) } catch (e) { denied = /forbidden/.test(e.message) }
    if (!denied) throw new Error(`${uid} accessed department Faculty analytics`)
  }
  let anonymousDenied = false
  try { await asRole('anon', null, `select department_operations_analytics(current_date - 7, current_date)`) } catch (e) { anonymousDenied = /permission denied/.test(e.message) }
  if (!anonymousDenied) throw new Error('anonymous visitor accessed department Faculty analytics')
})
await check('my_next_class(): Head and Faculty receive only their role-scoped confirmed class', async () => {
  const timetableRoom = await roomX('NEXT-CLASS-1', { owner: cs })
  const classId = (await db.query(`insert into bookings(room_id,user_id,department_id,instructor_id,title,source,status,kind,time_range) values
    ($1,$2,$3,$4,'Upcoming assigned class','schedule','confirmed','class',tstzrange(now() + interval '2 days', now() + interval '2 days' + interval '1 hour','[)')) returning id`,
    [timetableRoom, ids.head, cs, ids.fac])).rows[0].id
  const head = (await asRole('authenticated', ids.head, `select my_next_class('department') j`)).rows[0].j
  const faculty = (await asRole('authenticated', ids.fac, `select my_next_class('faculty') j`)).rows[0].j
  const other = (await asRole('authenticated', ids.other, `select my_next_class('faculty') j`)).rows[0].j
  if (head?.title !== 'Upcoming assigned class' || faculty?.title !== 'Upcoming assigned class' || head.starts_today || faculty.room_name !== 'NEXT-CLASS-1' || other?.title === 'Upcoming assigned class') throw new Error(JSON.stringify({ head, faculty, other }))
  const dashboard = (await asRole('authenticated', ids.fac, `select faculty_dashboard() j`)).rows[0].j
  if (dashboard.next_booking?.id === classId) throw new Error('personal booking card still duplicates the separate class card')
  for (const [uid, scope] of [[ids.fac, 'department'], [ids.reg, 'faculty'], [ids.admin, 'faculty']]) {
    let denied = false; try { await asRole('authenticated', uid, `select my_next_class('${scope}')`) } catch (e) { denied = /forbidden/.test(e.message) }
    if (!denied) throw new Error(`${uid} accessed ${scope} next class`)
  }
  let anonymousDenied = false
  try { await asRole('anon', null, `select my_next_class('faculty')`) } catch (e) { anonymousDenied = /permission denied/.test(e.message) }
  if (!anonymousDenied) throw new Error('anonymous visitor accessed next class')
})
await check('analytics(): invalid ranges and scopes are rejected', async () => {
  for (const sql of [`select analytics(current_date, current_date - 1)`, `select analytics(current_date - 400, current_date)`, `select analytics(current_date - 1, current_date, 'everything')`]) {
    let bad = false; try { await asRole('authenticated', ids.reg, sql) } catch (e) { bad = /invalid/.test(e.message) }
    if (!bad) throw new Error('accepted: ' + sql)
  }
})
await check('analytics(): a completed past booking shows up in counts, hours and the heatmap', async () => {
  const before = (await asRole('authenticated', ids.reg, `select analytics(current_date - 7, current_date) a`)).rows[0].a
  await db.query(`insert into bookings(room_id,user_id,title,source,status,kind,time_range) values ($1,$2,'a','nlp','completed','adhoc',tstzrange(now() - interval '2 days', now() - interval '2 days' + interval '2 hours'))`, [shared, ids.fac])
  const after = (await asRole('authenticated', ids.reg, `select analytics(current_date - 7, current_date) a`)).rows[0].a
  if (after.bookings !== before.bookings + 1 || after.by_source.nlp !== before.by_source.nlp + 1) throw new Error('count not updated')
  if (Number(after.booked_hours) - Number(before.booked_hours) !== 2) throw new Error('hours ' + before.booked_hours + ' -> ' + after.booked_hours)
  const sum = (h) => h.flat().reduce((a, b) => a + b, 0)
  if (sum(after.heatmap) !== sum(before.heatmap) + 1) throw new Error('heatmap not updated')
})
await check('account_analytics(): admin only, counts only', async () => {
  const a = (await asRole('authenticated', ids.admin, `select account_analytics() a`)).rows[0].a
  if (!Number.isInteger(a.awaiting_role) || a.by_role.registrar < 1 || a.monthly.length !== 12) throw new Error(JSON.stringify(a).slice(0, 200))
  if (/Ada Admin|Nina Newhire/.test(JSON.stringify(a))) throw new Error('names leaked')
  for (const uid of [ids.reg, ids.head, ids.fac]) {
    let denied = false; try { await asRole('authenticated', uid, `select account_analytics()`) } catch (e) { denied = /forbidden/.test(e.message) }
    if (!denied) throw new Error('non-admin got account analytics')
  }
})

await check('account_analytics(): departments without a head ignores inactive departments', async () => {
  const count = async () => (await asRole('authenticated', ids.admin, `select account_analytics() a`)).rows[0].a.departments_without_head
  const before = await count()
  const d = (await db.query(`insert into departments(name, active) values ('Closed Analytics Test', false) returning id`)).rows[0].id
  const after = await count()
  await db.query(`delete from departments where id=$1`, [d])
  if (after !== before) throw new Error(`inactive department counted: ${before} -> ${after}`)
})

await check('department schedules: registrar sees class subjects, rooms and times only; ad-hoc hidden; others refused', async () => {
  const wk = `date_trunc('week', now() at time zone 'Asia/Manila')::date`
  const r = (await db.query(`insert into rooms(code,name,building_id,capacity,floor,owner_department_id,designation) values ('DS-1','Lab',$1,20,1,$2,'department') returning id`, [bld, cs])).rows[0].id
  const at = (d, h) => `(${wk} + ${d})::timestamp at time zone 'Asia/Manila' + interval '${h} hours'`
  await db.query(`insert into bookings(room_id,user_id,department_id,title,source,status,kind,time_range) values
    ($1,$2,$3,'Computer Science 101','schedule','confirmed','class',tstzrange(${at(1, 9)}, ${at(1, 10)})),
    ($1,$2,$3,'Private meeting','form','confirmed','adhoc',tstzrange(${at(2, 9)}, ${at(2, 10)}))`, [r, ids.head, cs])
  const sum = (await asRole('authenticated', ids.reg, `select department_schedules(${wk}) a`)).rows[0].a
  const csRow = sum.find((x) => x.id === cs)
  if (!csRow || csRow.classes_week < 1 || csRow.by_day.length !== 7 || csRow.by_day[1] < 1) throw new Error('summary wrong: ' + JSON.stringify(csRow))
  const tt = (await asRole('authenticated', ids.reg, `select * from department_timetable('${cs}', ${wk})`)).rows
  if (!tt.some((x) => x.title === 'Computer Science 101')) throw new Error('class missing')
  if (tt.some((x) => x.title === 'Private meeting')) throw new Error('ad-hoc booking leaked')
  if (Object.keys(tt[0]).sort().join() !== 'ends,room_code,room_name,starts,status,title') throw new Error('extra columns: ' + Object.keys(tt[0]))
  if (/Fay Faculty|Otto Other/.test(JSON.stringify(tt))) throw new Error('faculty name leaked')
  for (const [role, uid] of [['authenticated', ids.head], ['authenticated', ids.fac], ['authenticated', ids.admin], ['anon', null]]) {
    for (const sql of [`select department_schedules(${wk})`, `select * from department_timetable('${cs}', ${wk})`]) {
      let denied = false; try { await asRole(role, uid, sql) } catch (e) { denied = /forbidden|permission denied/.test(e.message) }
      if (!denied) throw new Error(`${role} ${uid ?? ''} ran ${sql}`)
    }
  }
})

await check('term_class_counts(): registrar only, counts classes inside each semester', async () => {
  const sem = (await db.query(`insert into academic_calendar(kind,label,start_date,end_date,level) values ('semester','Test Semester','2032-01-05','2032-05-20','college') returning id`)).rows[0].id
  const r = (await db.query(`select id from rooms where active limit 1`)).rows[0].id
  await db.query(`insert into bookings(room_id,user_id,department_id,title,source,status,kind,time_range) values ($1,$2,$3,'Algebra','schedule','confirmed','class',tstzrange('2032-02-02T09:00:00+08:00','2032-02-02T10:00:00+08:00'))`, [r, ids.head, cs])
  const rows = (await asRole('authenticated', ids.reg, `select * from term_class_counts()`)).rows
  if (Number(rows.find((x) => x.semester_id === sem)?.classes) !== 1) throw new Error(JSON.stringify(rows))
  for (const uid of [ids.head, ids.fac, ids.admin]) {
    let denied = false; try { await asRole('authenticated', uid, `select * from term_class_counts()`) } catch (e) { denied = /forbidden/.test(e.message) }
    if (!denied) throw new Error('non-registrar allowed')
  }
})

await check('academic levels: terms need a level, exam weeks must not have one; old semesters became College', async () => {
  const lvl = (await db.query(`select level from academic_calendar where label = 'Test Sem'`)).rows[0].level
  if (lvl !== 'college') throw new Error('existing semester level ' + lvl)
  await asRole('authenticated', ids.reg, `insert into academic_calendar(kind,label,start_date,end_date,level) values ('semester','First Quarter','2033-08-01','2033-10-15','junior_high')`)
  for (const sql of [`insert into academic_calendar(kind,label,start_date,end_date) values ('semester','No level','2033-01-01','2033-02-01')`,
    `insert into academic_calendar(kind,label,start_date,end_date,level) values ('exam_week','Leveled exam week','2033-01-01','2033-01-01','college')`]) {
    let bad = false; try { await asRole('authenticated', ids.reg, sql) } catch (e) { bad = /academic_calendar_level_check/.test(e.message) }
    if (!bad) throw new Error('accepted: ' + sql)
  }
  let denied = false; try { await asRole('authenticated', ids.head, `insert into academic_calendar(kind,label,start_date,end_date,level) values ('semester','X','2033-01-01','2033-02-01','college')`) } catch (e) { denied = /row-level security|permission/.test(e.message) }
  if (!denied) throw new Error('non-registrar could add a term')
})

await check('holidays are gone: none stored, none can be added, and nothing skips them', async () => {
  const left = (await db.query(`select count(*) n from academic_calendar where kind = 'holiday'`)).rows[0].n
  if (Number(left) !== 0) throw new Error('holiday rows remain: ' + left)
  let bad = false; try { await asRole('authenticated', ids.reg, `insert into academic_calendar(kind,label,start_date,end_date) values ('holiday','Nope','2033-01-01','2033-01-01')`) } catch (e) { bad = /academic_calendar_kind_check/.test(e.message) }
  if (!bad) throw new Error('a holiday was accepted')
  const defs = (await db.query(`select string_agg(pg_get_functiondef(p.oid), ' ') d from pg_proc p where p.proname in ('book_recurring','schedule_analyze','confirm_schedule_import','room_day')`)).rows[0].d
  if (/holiday/.test(defs)) throw new Error('a function still mentions holidays')
})

await check('real rooms: Buildings A to D load (56 rooms), are re-runnable, and follow the designation rules', async () => {
  const sql = readFileSync('supabase/real-rooms.sql', 'utf8')
  await db.exec(sql); await db.exec(sql)
  const per = (await db.query(`select b.name, count(*) n from rooms r join buildings b on b.id = r.building_id where r.code ~ '^G[A-D]-[0-9]{3}$' and r.active group by b.name order by b.name`)).rows.map((r) => `${r.name}:${r.n}`).join()
  if (per !== 'Building A:11,Building B:6,Building C:20,Building D:19') throw new Error(per)
  const d = (await db.query(`select designation, count(*) n from rooms where code ~ '^G[A-D]-[0-9]{3}$' group by designation order by designation`)).rows.map((r) => `${r.designation}:${r.n}`).join()
  if (d !== 'department:51,unassigned:5') throw new Error(d)
  const un = (await db.query(`select string_agg(code, ',' order by code) c from rooms where designation = 'unassigned' and code ~ '^G[A-D]-[0-9]{3}$'`)).rows[0].c
  if (un !== 'GA-302,GA-304,GC-303,GC-403,GD-201') throw new Error(un)
  const cap = (await db.query(`select count(*) n from rooms where code ~ '^G[A-D]-[0-9]{3}$' and capacity <> 55`)).rows[0].n
  if (Number(cap) !== 0) throw new Error('capacity not 55 for ' + cap)
  const bad = (await db.query(`select count(*) n from rooms where code ~ '^G[A-D]-[0-9]{3}$' and (under_maintenance is not true) = (designation = 'unassigned')`)).rows[0].n
  if (Number(bad) !== 0) throw new Error('unassigned rooms must be closed to booking and the rest open: ' + bad)
  const fl = (await db.query(`select count(*) n from rooms where code ~ '^G[A-D]-[0-9]{3}$' and floor_id is null`)).rows[0].n
  if (Number(fl) !== 0) throw new Error('rooms without a floor: ' + fl)
})

await check('department programs: four colleges with their programs, Senior High School with its strands; departments.sql is rerunnable', async () => {
  const sql = readFileSync('supabase/departments.sql', 'utf8')
  await db.exec(sql); await db.exec(sql)
  const shs = (await db.query(`select programs from departments where name = 'Senior High School'`)).rows[0].programs
  if (shs.length !== 6) throw new Error('strands ' + shs.length)
  // Decision 2026-11-23: college programs are grouped into four colleges, each listing its programs.
  const cols = (await db.query(`select name, cardinality(programs) n from departments where name like 'College of%' and name in ('College of Informatics and Computing Sciences','College of Education','College of Business and Accountancy','College of Criminal Justice Education') order by name`)).rows
  if (cols.length !== 4 || cols.some((c) => c.n < 2)) throw new Error('colleges ' + JSON.stringify(cols))
  if ((await db.query(`select count(*) n from departments where name ~ '^(BS|BE|SHS)'`)).rows[0].n != 0) throw new Error('abbreviated name')
})

await check('schedule rooms: Annex Complab and Annex AVR are active department rooms (55 seats); GA Complab is GA-310; the Annex building is active', async () => {
  const r = (await db.query(`select r.code, b.name b, b.active ba, r.active, r.designation from rooms r join buildings b on b.id = r.building_id where r.code in ('ANNEX-COMPLAB','ANNEX-AVR') order by r.code`)).rows
  const got = r.map((x) => `${x.code}@${x.b}:${x.active && x.ba}:${x.designation}`).join()
  if (got !== 'ANNEX-AVR@Annex:true:department,ANNEX-COMPLAB@Annex:true:department') throw new Error(got)
  if ((await db.query(`select count(*) n from rooms where code in ('GA-COMPLAB') or capacity <> 55 and code in ('ANNEX-COMPLAB','ANNEX-AVR')`)).rows[0].n != 0) throw new Error('GA-COMPLAB exists or Annex capacity is not 55')
  const ga = (await db.query(`select name from rooms where code = 'GA-310'`)).rows[0].name
  if (!/\(GA Complab\)/.test(ga)) throw new Error('GA-310 name: ' + ga)
})

await check('import review: the owning head saves extracted data and issues, answers one, and the alias and rule are remembered', async () => {
  await as(ids.head)
  const id = (await imp([row('Review test', 2, '09:00', '10:00', sc1)])).id
  const issues = [{ page: 1, cell_key: 'p1:tue:0900', field: 'room', severity: 'red', code: 'room_unknown', message: 'Room "GA Complab" is not in the room list', extracted_value: 'GA Complab', suggestions: ['GA-309'] },
    { page: 1, cell_key: 'p1:tue:0900', field: 'instructor', severity: 'yellow', code: 'instructor_variant', message: 'probably the same person', extracted_value: 'Mr. Calvin Doce' }]
  const n = (await db.query(`select save_import_review($1, '{"pages":[]}'::jsonb, 'schedule.pdf', $2::jsonb) n`, [id, JSON.stringify(issues)])).rows[0].n
  if (n !== 2) throw new Error('saved ' + n)
  const seen = (await asRole('authenticated', ids.head, `select id, code from import_issues where import_id = '${id}' order by code`)).rows
  if (seen.length !== 2) throw new Error('owner sees ' + seen.length)
  if ((await asRole('authenticated', ids.fac, `select id from import_issues where import_id = '${id}'`)).rows.length) throw new Error('another user sees issues')
  const iv = seen.find((r) => r.code === 'instructor_variant').id
  await as(ids.head)
  await db.query(`select resolve_import_issue($1, 'resolved', '{"value":"Mr. Glen Calvin Doce"}'::jsonb, 'instructor', 'Mr. Calvin Doce', 'Mr. Glen Calvin Doce')`, [iv])
  const al = (await asRole('authenticated', ids.head, `select alias_norm, target from import_aliases`)).rows
  if (al.length !== 1 || al[0].alias_norm !== 'calvin doce') throw new Error(JSON.stringify(al))
  await as(ids.head)
  const rid = (await db.query(`select save_import_rule(null, 'Complab always means GA Complab', '{"kind":"room_alias","from":"Complab","to":"GA Complab"}'::jsonb) r`)).rows[0].r
  await db.query(`select save_import_rule($1, 'off', null)`, [rid])
  if ((await asRole('authenticated', ids.head, `select active from import_rules where id = '${rid}'`)).rows[0].active !== false) throw new Error('rule still active')
  const logged = Number((await db.query(`select count(*) n from audit_log where action in ('import_issue_resolved','import_alias_saved','import_rule_saved','import_rule_disabled')`)).rows[0].n)
  if (logged < 4) throw new Error('audit rows ' + logged)
  await as(ids.head)
  await db.query(`select save_import_review($1, null, 'again.pdf', '[]'::jsonb)`, [id])
  const left = (await db.query(`select status, count(*) n from import_issues where import_id = $1 group by status order by status`, [id])).rows.map((r) => `${r.status}:${r.n}`).join()
  if (left !== 'resolved:1') throw new Error('re-save kept ' + left)
})

await check('learning: a head edits and deletes a saved answer of their own department only, and both are audited', async () => {
  await as(ids.head)
  const id = (await imp([row('Learning test', 3, '09:00', '10:00', sc1)])).id
  await db.query(`select save_import_review($1, null, 'l.pdf', '[{"page":1,"cell_key":"p1:x","field":"room","severity":"red","code":"room_unknown","message":"m","extracted_value":"Main Hall"}]'::jsonb)`, [id])
  const iss = (await db.query(`select id from import_issues where import_id = $1`, [id])).rows[0].id
  await db.query(`select resolve_import_issue($1, 'resolved', '{}'::jsonb, 'room', 'Main Hall', 'r-old')`, [iss])
  const al = (await asRole('authenticated', ids.head, `select id, target from import_aliases where alias_norm = 'main hall'`)).rows[0]
  await as(ids.head)
  await db.query(`select update_import_alias($1, 'r-new')`, [al.id])
  if ((await asRole('authenticated', ids.head, `select target from import_aliases where id = '${al.id}'`)).rows[0].target !== 'r-new') throw new Error('not updated')
  await as(ids.fac)
  let denied = false; try { await db.query(`select delete_import_alias($1)`, [al.id]) } catch (e) { denied = /dept head only/.test(e.message) }
  if (!denied) throw new Error('faculty deleted an alias')
  await as(ids.head)
  await db.query(`select delete_import_alias($1)`, [al.id])
  if ((await asRole('authenticated', ids.head, `select count(*) n from import_aliases where id = '${al.id}'`)).rows[0].n != 0) throw new Error('not deleted')
  const n = Number((await db.query(`select count(*) n from audit_log where action in ('import_alias_updated','import_alias_deleted')`)).rows[0].n)
  if (n < 2) throw new Error('audit ' + n)
})

await check('approval: an import with an unanswered question cannot be confirmed, and nothing is booked; once answered it books', async () => {
  await as(ids.head)
  const id = (await imp([row('Approval test', 4, '15:00', '16:00', sc2)])).id
  await db.query(`select save_import_review($1, null, 'a.pdf', '[{"page":1,"cell_key":"p1:x","field":"time","severity":"yellow","code":"hours_units_mismatch","message":"m","extracted_value":"2 hours"}]'::jsonb)`, [id])
  const before = Number((await db.query(`select count(*) n from bookings where title = 'Approval test'`)).rows[0].n)
  let refused = false; try { await confirm(id) } catch (e) { refused = /answer every flagged question before confirming \(1 still open\)/.test(e.message) }
  if (!refused) throw new Error('confirmed with an open question')
  if (Number((await db.query(`select count(*) n from bookings where title = 'Approval test'`)).rows[0].n) !== before) throw new Error('bookings were kept')
  if ((await db.query(`select status from schedule_imports where id = $1`, [id])).rows[0].status !== 'preview') throw new Error('status changed')
  const iss = (await db.query(`select id from import_issues where import_id = $1`, [id])).rows[0].id
  await db.query(`select resolve_import_issue($1, 'dismissed', '{}'::jsonb)`, [iss])
  const r = await confirm(id)
  if (!(r.created > 0)) throw new Error('nothing booked: ' + JSON.stringify(r))
  if (!(await db.query(`select reviewed_at from schedule_imports where id = $1`, [id])).rows[0].reviewed_at) throw new Error('reviewed_at not set')
})

await check('import review: faculty cannot save reviews, resolve issues or write rules; tables reject direct writes', async () => {
  await as(ids.fac)
  for (const sql of [`select save_import_review('${crypto.randomUUID()}', null, 'x', '[]')`, `select resolve_import_issue('${crypto.randomUUID()}', 'resolved', '{}')`,
    `select save_import_rule(null, 'x', '{}')`]) {
    let denied = false; try { await db.query(sql) } catch (e) { denied = /dept head only/.test(e.message) }
    if (!denied) throw new Error('allowed: ' + sql)
  }
  let blocked = false; try { await asRole('authenticated', ids.head, `insert into import_rules(department_id, rule_text, rule, created_by) values ('${cs}', 'x', '{}', '${ids.head}')`) } catch { blocked = true }
  if (!blocked) throw new Error('direct insert allowed')
})

// Isolate the hours cases from the inventory and reservations used by ranking tests.
const eveningHall = await newBuilding('Evening Hall')
await db.query("update buildings set opens_at = '18:30', closes_at = '23:30' where id = $1", [eveningHall.id])
const eveningRoom = await roomX('EVE-1', { b: eveningHall.id, equip: ['hours-fixture'] })
const hoursSearch = (start, end, preferred) => find(start, end, 1, ['hours-fixture'], false, preferred)
await as(ids.fac)
await check('hours: full opening-to-closing interval appears in search and can be booked in UTC', async () => {
  assert.deepEqual(names(await hoursSearch(D2(18, '30'), D2(23, '30'))), ['EVE-1'])
  await book(eveningRoom, '2030-01-02T10:30:00Z', '2030-01-02T15:30:00Z')
})
await check('hours: an NLP booking one minute before opening is refused',
  () => book(eveningRoom, T(18, '29'), T(19), 'nlp'), 'opening hours')
await check('hours: an imported class extending past closing is refused', async () => {
  await as(ids.head)
  await book(eveningRoom, T(23), T(23, '31'), 'schedule', { kind: 'class' })
}, 'opening hours')
await check('hours: recurring bookings enforce the same interval', () =>
  db.query("select book_recurring($1,$2,$3,'Late class','daily','2030-01-04')", [eveningRoom, T(17), T(19)]), 'opening hours')
await check('hours: crossing a closed night is refused even when both clock times look open', async () => {
  const start = '2030-01-03T22:00:00+08:00', end = '2030-01-04T19:00:00+08:00'
  await book(eveningRoom, start, end)
}, 'opening hours')
await check('hours: closed rooms stay out of relaxed results and alternatives use actual evening hours', async () => {
  const j = await hoursSearch(T(17), T(18), bld)
  assert.deepEqual(j.results, [])
  assert.ok(j.alternative_times.length)
  for (const slot of j.alternative_times) {
    assert.equal(slot.top_room.room_id, eveningRoom)
    assert.ok(Date.parse(slot.start) >= Date.parse(T(18, '30')))
    assert.ok(Date.parse(slot.end) <= Date.parse(T(23, '30')))
  }
  const relaxed = await hoursSearch(T(21), T(22), bld)
  assert.equal(relaxed.relaxed_building, true)
  assert.deepEqual(names(relaxed), ['EVE-1'])
})
await check('hours: alternative and direct searches both reject a short range over midnight', async () => {
  const j = await hoursSearch('2030-01-03T23:00:00+08:00', '2030-01-04T00:30:00+08:00')
  assert.deepEqual(j.results, [])
  for (const slot of j.alternative_times) assert.ok(Date.parse(slot.end) <= Date.parse('2030-01-03T23:30:00+08:00'))
})
await check('hours: a building that closes at midnight accepts an end exactly at midnight', async () => {
  await db.query("update buildings set closes_at = '24:00' where id = $1", [eveningHall.id])
  const start = '2030-01-05T23:00:00+08:00', midnight = '2030-01-06T00:00:00+08:00'
  assert.deepEqual(names(await hoursSearch(start, midnight)), ['EVE-1'])
  await book(eveningRoom, start, midnight)
})
await check('assistant suggestions are private, idempotent and reuse successful choices', async () => {
  const search = (user, start, end, prev = null) => asRole('authenticated',user,
    `select assistant_find_rooms('${start}','${end}',1,array['hours-fixture'],false,null,null,${prev ? `'${prev}'` : 'null'}) j`).then(r => r.rows[0].j)
  const earlier = await search(ids.fac, T(17), T(18))
  const offered = await search(ids.fac, T(21), T(22), earlier.suggestion_id)
  const state = async id => (await asRole('authenticated',ids.fac,`select outcome from assistant_outcomes where id='${id}'`)).rows[0].outcome
  assert.equal(await state(earlier.suggestion_id),'retimed')
  const save = `select book_suggestion('${offered.suggestion_id}','${eveningRoom}','${T(21)}','${T(22)}','Fixture',1,'none',null,false) j`
  await assert.rejects(asRole('authenticated',ids.other,save), /Suggestion unavailable/)
  assert.equal((await asRole('authenticated',ids.other,`select * from assistant_outcomes where id='${offered.suggestion_id}'`)).rows.length,0)
  const first = await asRole('authenticated',ids.fac,save)
  assert.deepEqual((await asRole('authenticated',ids.fac,save)).rows,first.rows)
  assert.equal(await state(offered.suggestion_id),'accepted')
  // The second day already has a full evening booking; ask for an unoccupied day.
  const later = await search(ids.fac,'2030-01-07T20:00:00+08:00','2030-01-07T21:00:00+08:00')
  assert.ok(later.results[0].reasons.includes('Previously selected by you'))
  await db.query("update assistant_suggestions set created_at=now()-interval '25 hours' where id=$1",[later.suggestion_id])
  assert.equal(await state(later.suggestion_id),'abandoned')
})
await check('next booking belongs to the caller and starts in the future', async () => {
  const next = (await asRole('authenticated',ids.fac,'select my_next_booking() j')).rows[0].j
  const expected = (await db.query("select title from bookings where user_id=$1 and lower(time_range)>=now() and status in ('confirmed','pending','provisional') order by lower(time_range),id limit 1",[ids.fac])).rows[0]
  assert.equal(next.title,expected.title)
  assert.equal((await asRole('authenticated',ids.none,'select my_next_booking() j')).rows[0].j,null)
})

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
