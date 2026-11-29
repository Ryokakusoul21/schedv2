// Stage 7 check: cell-by-cell comparison of extracted and imported data (src/lib/importDiff.ts). Run: node scripts/test-import-diff.mjs
import { existsSync, readFileSync } from 'node:fs'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { collectPage, readPage } from '../src/lib/pdfGrid.ts'
import { buildImport } from '../src/lib/importMatch.ts'
import { cellMarks, diffImport } from '../src/lib/importDiff.ts'
import { layoutSheet, sheetSvg } from '../src/lib/importLayout.ts'

let pass = 0, fail = 0
const check = async (name, fn) => { try { await fn(); pass++; console.log('ok  ', name) } catch (e) { fail++; console.log('FAIL', name, '-', e.message) } }
const eq = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`\n  got  ${JSON.stringify(a)}\n  want ${JSON.stringify(b)}`) }

await check('marks: a failed check beats a moved block, which beats an unsure value; resolved cells turn green', () => {
  const m = cellMarks(
    [{ cellKey: 'a', kind: 'moved' }, { cellKey: 'b', kind: 'changed' }, { cellKey: 'c', kind: 'missing' }, { cellKey: 'd', kind: 'extra' }, { cellKey: 'e', kind: 'changed' }],
    [{ cell_key: 'a', severity: 'red' }, { cell_key: 'b', severity: 'yellow' }, { cell_key: 'f', severity: 'yellow' }], new Set(['e', 'f']))
  eq([...m].sort(), [['a', 'red'], ['b', 'yellow'], ['c', 'missing'], ['d', 'purple'], ['e', 'green'], ['f', 'green']])
})

const pdf = 'scripts/fixtures/schedule-1st-sem-2026.pdf', exp = 'scripts/fixtures/schedule-1st-sem-2026.expected.json'
if (!existsSync(pdf) || !existsSync(exp)) console.log('skip: real schedule fixtures are not present (they are git-ignored)')
else {
  const E = JSON.parse(readFileSync(exp, 'utf8'))
  const rows = [...readFileSync('supabase/real-rooms.sql', 'utf8').matchAll(/\('(G[A-D]-\d{3}|ANNEX-COMPLAB|ANNEX-AVR)', '([A-Z0-9]+)', '([^']+)'/g)]
  const rooms = rows.map(([, code, short, label]) => ({ id: code, code, short_code: short, name: label }))
  const task = pdfjs.getDocument({ data: new Uint8Array(readFileSync(pdf)), verbosity: 0 }), doc = await task.promise
  const pages = []
  for (let i = 1; i <= doc.numPages; i++) pages.push(readPage(i, await collectPage(await doc.getPage(i), pdfjs.OPS)))
  await task.destroy()
  const m = buildImport(pages, rooms), code = (id) => id, name = (id) => rooms.find((r) => r.id === id)?.name
  const base = diffImport(pages, m.classes, code, name)

  await check('an untouched import differs only where matching deliberately changed a value (6 subjects, 2 instructors)', () => {
    const subj = base.filter((d) => d.field === 'subject').map((d) => d.extracted).sort()
    eq(subj, E.known_issues.filter((k) => k.code === 'subject_variant').map((k) => k.value).sort())
    eq(base.filter((d) => d.field === 'instructor').map((d) => `${d.page}:${d.extracted}>${d.imported}`).sort(),
      ['14:Ms. Juna May Gatchalian>', '24:Mr. Calvin Doce>Mr. Glen Calvin Doce'])
    eq(base.filter((d) => !['subject', 'instructor'].includes(d.field)), [])
  })

  // Break a copy on purpose: drop one class, add one, move a day, stretch a time, swap a room.
  const cs = m.classes.map((c) => ({ ...c }))
  const at = (page, day, start) => cs.find((c) => c.page === page && c.days[0] === day && c.start === start)
  const dropped = at(1, 3, '07:30'), moved = at(2, 2, '10:00'), longer = at(3, 5, '10:00'), swapped = at(4, 6, '13:00')
  cs.splice(cs.indexOf(dropped), 1)
  moved.days = [4]
  longer.end = '13:00'
  swapped.roomId = 'GA-403'
  cs.push({ ...cs[0], cellKey: 'new:1', days: [6], start: '16:00', end: '17:00' })
  const broken = diffImport(pages, cs, code, name).filter((d) => !base.some((b) => b.cellKey === d.cellKey && b.field === d.field))

  await check('a broken copy reports every change: missing, extra, moved day, moved time, changed room', () => {
    eq(broken.map((d) => `${d.kind}:${d.field}:${d.cellKey}:${d.extracted}>${d.imported}`).sort(), [
      `changed:room:${swapped.cellKey}:GA 407>GA-403`,
      `extra:class:new:1:>${cs[0].subjectTitle} · Sat 16:00–17:00`,
      `missing:class:${dropped.cellKey}:Readings in the Philippine History · Wed 07:30–10:30>`,
      `moved:day:${moved.cellKey}:Tue>Thu`,
      `moved:time:${longer.cellKey}:10:00–12:00>10:00–13:00`,
    ])
  })
  await check('the redrawn page shows the broken cells: dashed ghost for the missing class, purple extra, orange moves', () => {
    const marks = cellMarks(diffImport(pages, cs, code, name), [])
    const svg1 = sheetSvg(layoutSheet(pages[0], cs, code), marks)
    if (!svg1.includes(`data-cell="${dropped.cellKey}"`) || !/stroke="#94A3B8" stroke-width="1.5" stroke-dasharray/.test(svg1)) throw new Error('missing class not drawn as a ghost')
    if (!svg1.includes('#7C4DDB')) throw new Error('extra class not purple')
    if (!sheetSvg(layoutSheet(pages[1], cs, code), marks).includes('#E8833A')) throw new Error('moved class not orange')
  })
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
