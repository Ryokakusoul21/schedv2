// Stage 8 check: comparison report rows and numbering (src/lib/importReport.ts) on the real PDF. Run: node scripts/test-import-report.mjs
import { existsSync, readFileSync } from 'node:fs'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { collectPage, readPage } from '../src/lib/pdfGrid.ts'
import { buildImport } from '../src/lib/importMatch.ts'
import { checkImport } from '../src/lib/importCheck.ts'
import { diffImport } from '../src/lib/importDiff.ts'
import { buildReport } from '../src/lib/importReport.ts'

let pass = 0, fail = 0
const check = async (name, fn) => { try { await fn(); pass++; console.log('ok  ', name) } catch (e) { fail++; console.log('FAIL', name, '-', e.message) } }
const eq = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${JSON.stringify(a)} != ${JSON.stringify(b)}`) }

const pdf = 'scripts/fixtures/schedule-1st-sem-2026.pdf'
if (!existsSync(pdf)) { console.log('skip: real schedule fixtures are not present (they are git-ignored)'); process.exit(0) }
const rows = [...readFileSync('supabase/real-rooms.sql', 'utf8').matchAll(/\('(G[A-D]-\d{3}|ANNEX-COMPLAB|ANNEX-AVR)', '([A-Z0-9]+)', '([^']+)'/g)]
const rooms = rows.map(([, code, short, label]) => ({ id: code, code, short_code: short, name: label, capacity: 55 }))
const task = pdfjs.getDocument({ data: new Uint8Array(readFileSync(pdf)), verbosity: 0 }), doc = await task.promise
const pages = []
for (let i = 1; i <= doc.numPages; i++) pages.push(readPage(i, await collectPage(await doc.getPage(i), pdfjs.OPS)))
await task.destroy()
const m = buildImport(pages, rooms), issues = [...m.issues, ...checkImport(pages, m.classes, rooms)], diffs = diffImport(pages, m.classes, (id) => id, (id) => rooms.find((r) => r.id === id)?.name)
const rooms50 = rooms.map((r) => ({ ...r, capacity: 50 }))  // 52 students fit in 55, so the capacity row is checked at 50
const before50 = buildReport(pages, [...m.issues, ...checkImport(pages, m.classes, rooms50)], diffs)
const before = buildReport(pages, issues, diffs, { file: 'UPDATED CLASS SCHEDULE 1ST SEM SY2627.pdf' })

await check('before review: every problem appears once, red first, with a section heading per affected section', () => {
  const items = before.sections.flatMap((s) => s.items)
  eq(items.filter((x) => x.severity === 'red').length, issues.filter((i) => i.severity === 'red').length)
  eq(items.filter((x) => x.severity === 'yellow').length, issues.filter((i) => i.severity === 'yellow').length)
  for (const s of before.sections) { const r = s.items.map((x) => x.severity); if (r.join() !== [...r].sort((a, b) => ['red', 'yellow', 'change'].indexOf(a) - ['red', 'yellow', 'change'].indexOf(b)).join()) throw new Error(s.section + ' not red first') }
  eq(before.rows.filter((r) => r.kind === 'group').length, before.sections.length)
  if (!before.title.includes('Before Review') || !before.meta.includes('25 sections') || !before.meta.includes('183 classes')) throw new Error(before.meta.join(' | '))
})
await check('numbers: one per cell, starting at 1 in each section, shared by the table and the pages', () => {
  for (const s of before.sections) {
    const nums = before.numbers.get(s.page)
    eq([...nums.values()], [...Array(nums.size)].map((_, i) => i + 1))
    for (const x of s.items) if (nums.get(x.cellKey) !== x.n) throw new Error(`${s.section} ${x.cellKey}`)
  }
})
await check('rows read plainly: BSIT-1A capacity and the GA-309 clash are listed with both values', () => {
  const a = before50.sections.find((s) => s.section === 'BSIT-1A')
  if (!a.items.some((x) => x.field === 'Class size' && x.when === 'Whole section' && x.problem.startsWith('52 students'))) throw new Error('capacity row')
  const f = before.sections.find((s) => s.section === 'BSIT-2F')
  if (!f.items.some((x) => x.field === 'Room' && x.problem.includes('GA-309') && x.when === 'Fri 1:00–2:00')) throw new Error('clash row')
})
await check('after approval: results replace status, a head change is listed, and the change log is added', () => {
  const answered = issues.map((i, k) => ({ ...i, status: k === 0 ? 'resolved' : 'dismissed', resolution: k === 0 ? 'GA-403' : null }))
  const cs = m.classes.map((c) => (c.page === 4 && c.days[0] === 6 && c.start === '13:00' ? { ...c, roomId: 'GA-403' } : c))
  const after = buildReport(pages, answered, diffImport(pages, cs, (id) => id, (id) => rooms.find((r) => r.id === id)?.name), { final: true, changes: [{ at: '27 Nov 2026 2:10 PM', who: 'Head of Department', what: 'BSIT-1D Sat 1:00 room GA 407 to GA-403' }] })
  if (!after.title.includes('Approved') || after.columns.at(-1).label !== 'Result') throw new Error(after.title)
  if (!after.sections.flatMap((s) => s.items).some((x) => x.status.startsWith('Fixed · GA-403'))) throw new Error('no fixed row')
  if (!after.sections.find((s) => s.section === 'BSIT-1D').items.some((x) => x.severity === 'change' && x.problem === 'Room changed')) throw new Error('no change row')
  eq(after.rows.at(-2).cells[0], 'Change log')
})
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
