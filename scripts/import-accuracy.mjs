// Accuracy of the schedule import against the hand-checked expected result, field by field.
// Writes artifacts/import-accuracy.json and exits 1 if any field is below 100%. Run: node scripts/import-accuracy.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { collectPage, readPage } from '../src/lib/pdfGrid.ts'
import { buildImport } from '../src/lib/importMatch.ts'
import { checkImport } from '../src/lib/importCheck.ts'

const pdf = 'scripts/fixtures/schedule-1st-sem-2026.pdf', exp = 'scripts/fixtures/schedule-1st-sem-2026.expected.json'
if (!existsSync(pdf) || !existsSync(exp)) { console.log('skip: real schedule fixtures are not present (they are git-ignored)'); process.exit(0) }
const E = JSON.parse(readFileSync(exp, 'utf8'))
const rows = [...readFileSync('supabase/real-rooms.sql', 'utf8').matchAll(/\('(G[A-D]-\d{3}|ANNEX-COMPLAB|ANNEX-AVR)', '([A-Z0-9]+)', '([^']+)'/g)]
const rooms = rows.map(([, code, short, label]) => ({ id: code, code, short_code: short, name: label, capacity: 55 }))
const t0 = performance.now()
const task = pdfjs.getDocument({ data: new Uint8Array(readFileSync(pdf)), verbosity: 0 }), doc = await task.promise
const pages = []
for (let i = 1; i <= doc.numPages; i++) pages.push(readPage(i, await collectPage(await doc.getPage(i), pdfjs.OPS)))
await task.destroy()
const m = buildImport(pages, rooms), checks = checkImport(pages, m.classes, rooms)
const ms = Math.round(performance.now() - t0)

const F = {}
const tally = (k, ok) => { F[k] ??= [0, 0]; F[k][1]++; if (ok) F[k][0]++ }
const DAY = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 }
E.pages.forEach((ep, i) => {
  const g = pages[i]
  tally('section header', g.section?.replace(/\s*\W\s*/, '-') === ep.section && g.students === ep.students && g.adviser === ep.adviser)
  tally('subject table', JSON.stringify(g.legend) === JSON.stringify(ep.legend))
  for (const ec of ep.classes) {
    const days = ec.days ?? [ec.day]
    const x = g.classes.find((c) => c.days[0] === days[0] && c.start === ec.start)
    const mc = m.classes.find((c) => c.page === ep.page && c.days[0] === DAY[days[0]] && c.start === ec.start)
    tally('day', x && x.days.join() === days.join())
    tally('start and end time', x && x.end === ec.end)
    tally('subject as printed', x && (ec.kind === 'practicum' ? x.text === ec.text : x.subjectText === ec.subject_text))
    tally('room as printed', x && x.roomText === ec.room_text)
    tally('subject matched', mc && mc.subjectCode === ec.subject)
    tally('room matched', mc && mc.roomId === ec.room)
  }
})
// Problems: every known problem must be raised (recall) and nothing else (precision).
const key = (k) => `${k.page}|${k.code}|${k.value ?? k.extracted_value}`
const got = [...m.issues, ...checks].map((k) => (['hours_units_mismatch', 'legend_not_in_grid'].includes(k.code) ? `${k.page}|${k.code}|${k.cell_key.split(':').pop()}` : key(k)))
const want = E.known_issues.map((k) => (['hours_units_mismatch', 'legend_not_in_grid'].includes(k.code) ? `${k.page}|${k.code}|${k.value}` : key(k)))
for (const w of want) tally('problems found', got.includes(w))
for (const g of new Set(got)) tally('no false problems', want.includes(g))

const report = { date: new Date().toISOString(), file: 'UPDATED CLASS SCHEDULE 1ST SEM SY2627.pdf', pages: pages.length, classes: E.checked.classes, ms, fields: {} }
let bad = 0
console.log(`Import accuracy · ${pages.length} pages · ${E.checked.classes} classes · read and matched in ${ms} ms`)
for (const [k, [ok, n]] of Object.entries(F)) {
  const pct = (100 * ok) / n
  report.fields[k] = { correct: ok, total: n, percent: Number(pct.toFixed(2)) }
  if (ok !== n) bad++
  console.log(`  ${ok === n ? 'ok  ' : 'LOW '} ${k.padEnd(20)} ${String(ok).padStart(4)}/${String(n).padEnd(4)} ${pct.toFixed(1)}%`)
}
mkdirSync('artifacts', { recursive: true })
writeFileSync('artifacts/import-accuracy.json', JSON.stringify(report, null, 2))
process.exit(bad ? 1 : 0)
