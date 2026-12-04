// Stage 4 check: cleaning and matching (src/lib/importMatch.ts), alone and on the real PDF. Run: node scripts/test-import-match.mjs
import { existsSync, readFileSync } from 'node:fs'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { collectPage, readPage } from '../src/lib/pdfGrid.ts'
import { buildImport, cleanText, importNorm, matchFaculty, sectionCode } from '../src/lib/importMatch.ts'
import { rowsFromTable } from '../supabase/functions/_shared/schedule.ts'

let pass = 0, fail = 0
const check = async (name, fn) => { try { await fn(); pass++; console.log('ok  ', name) } catch (e) { fail++; console.log('FAIL', name, '-', e.message) } }
const eq = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${JSON.stringify(a)} != ${JSON.stringify(b)}`) }

// Room list as the app would load it: every real room code (id = code here).
const codes = [...readFileSync('supabase/real-rooms.sql', 'utf8').matchAll(/\('(G[A-D]-\d{3}|ANNEX-COMPLAB|ANNEX-AVR)', '([A-Z0-9]+)', '([^']+)'/g)]
const rooms = codes.map(([, code, short, label]) => ({ id: code, code, short_code: short, name: code.startsWith('G') && /\d/.test(code) ? `${code} ${label}` : label }))

const page = (legend, classes, section = 'BSIT – 9Z') => ({ page: 1, width: 600, height: 800, program: null, year: null, section, adviser: null, students: 40, warnings: [], legend,
  classes: classes.map(([text, roomText, day = 'mon', start = '07:00', end = '10:00'], i) => ({ cellKey: `p1:${day}:${i}`, days: [day], start, end, text, subjectText: text, roomText, box: { x0: 0, y0: 0, x1: 1, y1: 1 } })) })
const L = (code, title, instructor = 'Mr. Juan P. Cruz', units = 3) => ({ code, title, units, instructor })

await check('cleaning: dashes, line-break hyphens, section codes, names', () => {
  eq(cleanText('Introduction to Human- Computer   Interaction'), 'Introduction to Human-Computer Interaction')
  eq(cleanText('Civic Welfare Training Services – 1'), 'Civic Welfare Training Services - 1')
  eq(sectionCode('BSIT – 1A'), 'BSIT-1A')
  eq(importNorm('Mr. Glen  Calvin Doce'), 'glen calvin doce')
})
await check('faculty links: unique normalized names match across Last, Given and title formats', () => {
  eq(matchFaculty('Dr. Jane M. Cruz', [{ id: 'f1', full_name: 'Cruz, Jane M.' }]), { status: 'matched', facultyId: 'f1' })
})
await check('faculty links: duplicate, partial and missing names remain unassigned', () => {
  const people = [{ id: 'f1', full_name: 'Cruz, Jane M.' }, { id: 'f2', full_name: 'Cruz, Jane A.' }]
  eq(matchFaculty('Jane M. Cruz', people), { status: 'ambiguous', facultyId: null })
  eq(matchFaculty('Cruz', people), { status: 'unmatched', facultyId: null })
  eq(matchFaculty(null, people), { status: 'missing', facultyId: null })
})
await check('table schedule import retains the optional instructor name', () => {
  const result = rowsFromTable([['subject', 'day', 'start', 'end', 'room', 'section', 'instructor'], ['Math 1', 'Mon', '09:00', '10:00', 'GA-404', 'A', 'Jane Cruz']], rooms)
  eq(result.rows[0].instructor, 'Jane Cruz')
})
await check('subjects: exact titles need no review; short, plural and labelled forms are suggested in yellow', () => {
  const leg = [L('CC102', 'Computer Programming 1'), L('ITC8', 'Systems Administration and Maintenance'), L('ITC10', 'Systems Analysis and Design'), L('CSC2', 'Discrete Structures-2'), L('NSTP1', 'Civic Welfare Training Services -1')]
  const r = buildImport([page(leg, [['Computer Programming 1', 'GA 309'], ['Computer Programming', 'GA 309', 'tue'], ['System Admin BSIT 3B', 'GA 309', 'wed'], ['Discrete Structure 2', 'GA 309', 'thu'], ['Civic Welfare Training Services - 1', 'GA 309', 'fri']])], rooms)
  eq(r.classes.map((c) => c.subjectCode), ['CC102', 'CC102', 'ITC8', 'CSC2', 'NSTP1'])
  eq(r.issues.filter((i) => i.field === 'subject').map((i) => `${i.severity}:${i.code}:${i.extracted_value}`), ['yellow:subject_variant:Computer Programming', 'yellow:subject_variant:System Admin BSIT 3B', 'yellow:subject_variant:Discrete Structure 2'])
})
await check('subjects: text that fits no title is red with the closest titles suggested', () => {
  const r = buildImport([page([L('GE1', 'Purposive Communication'), L('GE2', 'Readings in the Philippine History')], [['Basket Weaving', 'GA 309']])], rooms)
  eq(r.issues.map((i) => `${i.severity}:${i.code}`), ['red:subject_unmatched'])
  if (r.issues[0].suggestions.length !== 2) throw new Error('suggestions ' + r.issues[0].suggestions)
})
await check('rooms: codes, added rooms, TBA, unknown and a learned alias', () => {
  const leg = [L('GE1', 'Purposive Communication')]
  const r = buildImport([page(leg, [['Purposive Communication', 'GA 309'], ['Purposive Communication', 'Annex AVR', 'tue'], ['Purposive Communication', 'TBA', 'wed'], ['Purposive Communication', 'GZ 999', 'thu'], ['Purposive Communication', 'Main Hall', 'fri']])],
    rooms, [{ kind: 'room', alias_norm: 'main hall', target: 'GA-403' }])
  eq(r.classes.map((c) => c.roomId), ['GA-309', 'ANNEX-AVR', null, null, 'GA-403'])
  eq(r.issues.map((i) => `${i.severity}:${i.code}`), ['yellow:room_tba', 'red:room_unknown'])
  eq(r.rows.map((x) => x.confidence), ['high', 'high', 'medium', 'low', 'high'])
})
await check('"GA Complab" is room GA-310 (not a separate room); "Annex Complab" and "Annex AVR" are their own rooms; GA-310 still answers to its code', () => {
  const leg = [L('GE1', 'Purposive Communication')]
  const r = buildImport([page(leg, [['Purposive Communication', 'GA Complab'], ['Purposive Communication', 'Annex Complab', 'tue'], ['Purposive Communication', 'Annex AVR', 'wed'], ['Purposive Communication', 'GA 310', 'thu']])], rooms)
  eq(r.classes.map((c) => c.roomId), ['GA-310', 'ANNEX-COMPLAB', 'ANNEX-AVR', 'GA-310'])
  eq(r.issues.length, 0)
  if (rooms.some((x) => x.code === 'GA-COMPLAB')) throw new Error('GA-COMPLAB must not exist')
})
await check('instructors: middle initials are the same person; missing first name, partial name and mixed names are flagged', () => {
  const a = page([L('A1', 'Alpha', 'Mr. Glen Calvin Doce'), L('A2', 'Beta', 'Ms. Juna May Diaz'), L('A3', 'Gamma', 'Ms. Joynelyn Gatchalian'), L('A4', 'Delta', 'Mr. Jonnel M. Bilaos')], [])
  const b = { ...page([L('B1', 'Alpha', 'Mr. Calvin Doce'), L('B2', 'Beta', 'Ms. Juna May Gatchalian'), L('B3', 'Gamma', 'Ms. Tablasan'), L('B4', 'Delta', 'Mr. Jonnel Bilaos')], []), page: 2 }
  const r = buildImport([a, b], rooms)
  eq(r.issues.map((i) => `${i.severity}:${i.code}:${i.extracted_value}`), ['yellow:instructor_variant:Mr. Calvin Doce', 'red:instructor_ambiguous:Ms. Juna May Gatchalian', 'yellow:instructor_incomplete:Ms. Tablasan'])
  eq(r.issues[1].suggestions, ['Ms. Juna May Diaz', 'Ms. Joynelyn Gatchalian'])
  const learned = buildImport([a, b], rooms, [{ kind: 'instructor', alias_norm: 'calvin doce', target: 'Mr. Glen Calvin Doce' }])
  if (learned.issues.some((i) => i.extracted_value === 'Mr. Calvin Doce')) throw new Error('alias ignored')
})

const pdf = 'scripts/fixtures/schedule-1st-sem-2026.pdf', exp = 'scripts/fixtures/schedule-1st-sem-2026.expected.json'
if (!existsSync(pdf) || !existsSync(exp)) console.log('skip: real schedule fixtures are not present (they are git-ignored)')
else {
  const E = JSON.parse(readFileSync(exp, 'utf8'))
  const task = pdfjs.getDocument({ data: new Uint8Array(readFileSync(pdf)), verbosity: 0 }), doc = await task.promise
  const pages = []
  for (let i = 1; i <= doc.numPages; i++) pages.push(readPage(i, await collectPage(await doc.getPage(i), pdfjs.OPS)))
  await task.destroy()
  const r = buildImport(pages, rooms)
  await check('real PDF: every class gets the expected subject code and room', () => {
    const bad = []
    E.pages.forEach((ep) => ep.classes.forEach((ec) => {
      const day = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 }[(ec.days ?? [ec.day])[0]]
      const c = r.classes.find((x) => x.page === ep.page && x.days[0] === day && x.start === ec.start)
      if (!c || c.subjectCode !== ec.subject || c.roomId !== ec.room) bad.push(`p${ep.page} ${ec.start} ${c?.subjectCode}/${c?.roomId}`)
    }))
    if (bad.length) throw new Error(bad.slice(0, 8).join(' | '))
  })
  await check('real PDF: the matching flags are exactly the known matching problems', () => {
    const stage4 = new Set(['subject_variant', 'subject_unmatched', 'room_unknown', 'room_ambiguous', 'room_missing', 'room_tba', 'instructor_variant', 'instructor_incomplete', 'instructor_ambiguous'])
    const key = (k) => `${k.page}|${k.code}|${k.value ?? k.extracted_value}`
    const want = E.known_issues.filter((k) => stage4.has(k.code)).map(key).sort()
    const got = [...new Set(r.issues.map(key))].sort()
    const missing = want.filter((x) => !got.includes(x)), extra = got.filter((x) => !want.includes(x))
    if (missing.length || extra.length) throw new Error(`missing ${missing.join(', ')} · extra ${extra.join(', ')}`)
  })
  await check('real PDF: rows for the booking preview (practicum kept as no room needed, multi-day blocks expanded)', () => {
    const all = E.pages.flatMap((p) => p.classes)
    const days = (list) => list.reduce((a, c) => a + (c.days ?? [c.day]).length, 0)
    if (r.rows.length !== days(all)) throw new Error(`${r.rows.length} rows, expected ${days(all)}`)
    if (r.rows.filter((x) => x.no_room).length !== days(all.filter((c) => c.kind === 'practicum'))) throw new Error('practicum rows must be marked no room needed')
    if (r.rows.some((x) => x.no_room && x.room_id)) throw new Error('a no room class holds a room')
    if (r.rows.some((x) => x.day < 1 || x.day > 6 || !x.section)) throw new Error('bad day or section')
  })
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
