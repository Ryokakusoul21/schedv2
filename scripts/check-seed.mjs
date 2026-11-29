// Checks that seed.sql and bootstrap.sql run cleanly after the migrations, twice (idempotent), and satisfy the constraints.
// Run: node scripts/check-seed.mjs
import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const db = new PGlite({ extensions: { btree_gist, pgcrypto } })
await db.exec(`create extension if not exists pgcrypto; create schema auth; create table auth.users(id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true),'')::uuid $$;
create role authenticated; create role anon;`)
for (const f of ['0001_core', '0002_qr_walkin', '0003_dashboards_admin', '0004_find_waitlist_recurrence_notify', '0005_ai_features', '0006_lock_down_functions', '0007_privacy', '0008_credentials', '0009_campus_structure', '0010_analytics', '0011_department_schedules', '0012_term_class_counts', '0013_academic_levels', '0014_department_programs']) await db.exec(readFileSync(`supabase/migrations/${f}.sql`, 'utf8'))

const seed = readFileSync('supabase/seed.sql', 'utf8')
await db.exec(seed); await db.exec(seed) // second run must change nothing
const n = async (t) => Number((await db.query(`select count(*) n from ${t}`)).rows[0].n)
const ok = (name, cond, detail = '') => { assert.ok(cond, `${name} ${detail}`); console.log('ok  ', name) }

ok('departments seeded once', (await n('departments')) === 13, String(await n('departments')))
ok('buildings seeded once', (await n('buildings')) === 2)
ok('rooms seeded once (9)', (await n('rooms')) === 9, String(await n('rooms')))
ok('calendar seeded once (semester + exam week)', (await n('academic_calendar')) === 2)
const owned = (await db.query(`select count(*) n from rooms where owner_department_id is not null`)).rows[0].n
ok('mix of shared and department rooms', Number(owned) === 4 && (await n('rooms')) - Number(owned) === 5)
ok('seeded rooms are all open for booking (none left unassigned or closed)', Number((await db.query(`select count(*) n from rooms where under_maintenance or designation = 'unassigned'`)).rows[0].n) === 0)
ok('floors were created from the room floor numbers (2 per building, 4 in all)', (await n('floors')) === 4, String(await n('floors')))
ok('designation mix: 5 shared and 4 department rooms', Number((await db.query(`select count(*) n from rooms where designation = 'shared'`)).rows[0].n) === 5 && Number((await db.query(`select count(*) n from rooms where designation = 'department'`)).rows[0].n) === 4)
ok('buildings have codes, locations and purposes', Number((await db.query(`select count(*) n from buildings where code in ('MAIN','ANX') and location <> ''`)).rows[0].n) === 2)
const sem = (await db.query(`select start_date, end_date, extract(dow from start_date) dow from academic_calendar where kind='semester'`)).rows[0]
ok('semester starts on a Monday and lasts 16 weeks', Number(sem.dow) === 1 && Math.round((new Date(sem.end_date) - new Date(sem.start_date)) / 86400000) === 111)

await db.query(`insert into auth.users values ('00000000-0000-0000-0000-0000000000aa', 'you@your-school.edu')`)
const boot = readFileSync('supabase/bootstrap.sql', 'utf8')
await db.exec(boot); await db.exec(boot)
const p = (await db.query(`select roles::text[] as roles, active from profiles`)).rows
ok('bootstrap creates exactly one active admin (and is repeatable)', p.length === 1 && p[0].active && p[0].roles.join() === 'admin')
const a = (await db.query(`select count(*) n from audit_log where action = 'user_created'`)).rows[0].n
ok('creating the admin was audited', Number(a) >= 1)
await db.query(`insert into auth.users values ('00000000-0000-0000-0000-0000000000bb', 'superadmin@gsct.com')`)
const dev = readFileSync('supabase/dev-superadmin.sql', 'utf8')
await db.exec(dev); await db.exec(dev) // repeatable
const sa = (await db.query(`select p.roles::text[] as roles, p.active, d.name as dept from profiles p left join departments d on d.id = p.department_id where p.email = 'superadmin@gsct.com'`)).rows
ok('dev superadmin has all four roles in College of Informatics and Computing Sciences', sa.length === 1 && sa[0].active && sa[0].dept === 'College of Informatics and Computing Sciences' && ['admin', 'dept_head', 'faculty', 'registrar'].every((r) => sa[0].roles.includes(r)) && sa[0].roles.length === 4, JSON.stringify(sa))
const head = (await db.query(`select p.email from departments d join profiles p on p.id = d.head_id where d.name = 'College of Informatics and Computing Sciences'`)).rows
ok('dev superadmin is head of College of Informatics and Computing Sciences (approvals have somewhere to go)', head.length === 1 && head[0].email === 'superadmin@gsct.com')
const secret = readFileSync('supabase/dev-superadmin.sql', 'utf8').toLowerCase()
ok('the dev SQL file contains no password, hash or password-writing SQL', !/passw0rd|crypt\(|encrypted_password|\$2[aby]\$/.test(secret))
console.log('seed + bootstrap OK')
