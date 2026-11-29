// Stage 5 check: validation rules (src/lib/importCheck.ts), alone and on the real PDF. Run: node scripts/test-import-check.mjs
import { existsSync, readFileSync } from 'node:fs'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { collectPage, readPage } from '../src/lib/pdfGrid.ts'
import { buildImport } from '../src/lib/importMatch.ts'
import { checkImport } from '../src/lib/importCheck.ts'

let pass = 0, fail = 0
const check = async (name, fn) => { try { await fn(); pass++; console.log('ok  ', name) } catch (e) { fail++; console.log('FAIL', name, '-', e.message) } }
const eq = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${JSON.stringify(a)} != ${JSON.stringify(b)}`) }

const rooms = [{ id: 'r1', code: 'GA-309', capacity: 50 }, { id: 'r2', code: 'GA-303', capacity: 50 }, { id: 'r3', code: 'GD-302', capacity: 60 }]
let n = 0
const cls = (page, section, code, days, start, end, roomId, instructor = null, kind = 'class') =>
  ({ page, cellKey: `p${page}:${n++}`, section, kind, days, start, end, subjectText: code, subjectCode: code, subjectTitle: code, roomText: null, roomId, instructorText: instructor, instructor })
const pg = (page, legend, students = 40) => ({ page, section: `S-${page}`, students, legend: legend.map(([code, units, title = code]) => ({ code, title, units, instructor: null })), classes: [], warnings: [] })
const codes = (xs) => xs.map((i) => `${i.severity}:${i.code}`).sort()

await check('hours per week must equal units (two meetings add up; practicum is skipped)', () => {
  const p = pg(1, [['A', 3], ['B', 3], ['C', 2], ['P', 6, 'Practicum (500 HRS)']])
  const c = [cls(1, 'S-1', 'A', [1], '07:00', '08:30', 'r1'), cls(1, 'S-1', 'A', [3], '07:00', '08:30', 'r1'), cls(1, 'S-1', 'B', [2], '07:00', '09:00', 'r1'),
    cls(1, 'S-1', 'C', [4], '07:00', '09:00', 'r1'), cls(1, 'S-1', 'P', [1, 2, 3, 4, 5], '07:00', '17:00', null, null, 'practicum')]
  const r = checkImport([p], c, rooms)
  eq(codes(r), ['yellow:hours_units_mismatch'])
  eq(r[0].message, 'B meets 2 hours a week for 3 units')
})
await check('a listed subject with no class is red', () => eq(codes(checkImport([pg(1, [['A', 3], ['T', 3]])], [cls(1, 'S-1', 'A', [1], '07:00', '10:00', 'r1')], rooms)), ['red:legend_not_in_grid']))
await check('two classes of one section at the same time is red; back-to-back is fine', () => {
  const c = [cls(1, 'S-1', 'A', [1], '07:00', '08:30', 'r1'), cls(1, 'S-1', 'B', [1], '08:00', '09:00', 'r2'), cls(1, 'S-1', 'B', [1], '09:00', '10:00', 'r2')]
  eq(codes(checkImport([pg(1, [])], c, rooms)), ['red:section_overlap'])
})
await check('class size above a room capacity is red and names the room once', () => {
  const r = checkImport([pg(1, [], 52)], [cls(1, 'S-1', 'A', [1], '07:00', '10:00', 'r1'), cls(1, 'S-1', 'A', [2], '07:00', '10:00', 'r1'), cls(1, 'S-1', 'B', [3], '07:00', '10:00', 'r3')], rooms)
  eq(codes(r), ['red:over_capacity']); eq(r[0].message, '52 students; GA-309 holds 50')
})
await check('a room or an instructor in two sections at once is red; touching times and rooms without an id are not', () => {
  const c = [cls(1, 'S-1', 'A', [5], '11:00', '14:00', 'r1', 'Ms. Ana Cruz'), cls(2, 'S-2', 'B', [5], '13:00', '14:00', 'r1'),
    cls(2, 'S-2', 'C', [2], '10:00', '11:30', 'r2', 'Ms. Ana Cruz'), cls(3, 'S-3', 'D', [2], '11:00', '13:00', 'r3', 'Ms. Ana Cruz'),
    cls(3, 'S-3', 'E', [5], '14:00', '15:00', 'r1'), cls(1, 'S-1', 'F', [4], '07:00', '10:00', null), cls(2, 'S-2', 'G', [4], '07:00', '10:00', null)]
  const r = checkImport([pg(1, []), pg(2, []), pg(3, [])], c, rooms)
  eq(codes(r), ['red:instructor_conflict', 'red:room_conflict'])
  eq(r.find((i) => i.code === 'room_conflict').message, 'GA-309 is used by S-1 A and S-2 B on Friday 11:00 AM and 1:00 PM')
})

const pdf = 'scripts/fixtures/schedule-1st-sem-2026.pdf', exp = 'scripts/fixtures/schedule-1st-sem-2026.expected.json'
if (!existsSync(pdf) || !existsSync(exp)) console.log('skip: real schedule fixtures are not present (they are git-ignored)')
else {
  const E = JSON.parse(readFileSync(exp, 'utf8'))
  const roomRows = [...readFileSync('supabase/real-rooms.sql', 'utf8').matchAll(/\('(G[A-D]-\d{3}|ANNEX-COMPLAB|ANNEX-AVR)', '([A-Z0-9]+)', '([^']+)'/g)]
    .map(([, code, short, label]) => ({ id: code, code, short_code: short, name: label, capacity: 55 }))
  const task = pdfjs.getDocument({ data: new Uint8Array(readFileSync(pdf)), verbosity: 0 }), doc = await task.promise
  const pages = []
  for (let i = 1; i <= doc.numPages; i++) pages.push(readPage(i, await collectPage(await doc.getPage(i), pdfjs.OPS)))
  await task.destroy()
  const m = buildImport(pages, roomRows), got = checkImport(pages, m.classes, roomRows)
  await check('real PDF: the checks raise exactly the known problems (hours, missing subject, 9 room and 5 instructor clashes; none for capacity at 55)', () => {
    const mine = new Set(['hours_units_mismatch', 'legend_not_in_grid', 'section_overlap', 'over_capacity', 'room_conflict', 'instructor_conflict'])
    const key = (k) => `${k.page}|${k.code}|${k.code === 'hours_units_mismatch' || k.code === 'legend_not_in_grid' ? (k.value ?? k.cell_key.split(':').pop()) : (k.value ?? k.extracted_value)}`
    const want = E.known_issues.filter((k) => mine.has(k.code)).map(key).sort()
    const have = got.map((k) => k.code === 'hours_units_mismatch' || k.code === 'legend_not_in_grid' ? `${k.page}|${k.code}|${k.cell_key.split(':').pop()}` : key(k)).sort()
    const missing = want.filter((x) => !have.includes(x)), extra = have.filter((x) => !want.includes(x))
    if (missing.length || extra.length) throw new Error(`missing ${missing.join(', ')} · extra ${extra.join(', ')}`)
    eq(got.filter((i) => i.code === 'room_conflict').length, 9); eq(got.filter((i) => i.code === 'instructor_conflict').length, 5)
  })
  await check('real PDF: no section has two classes at the same time', () => eq(got.filter((i) => i.code === 'section_overlap').length, 0))
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
