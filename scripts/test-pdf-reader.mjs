// Stage 3 check: the line-based PDF reader (src/lib/pdfGrid.ts) against the hand-checked expected result. Run: node scripts/test-pdf-reader.mjs
import { existsSync, readFileSync } from 'node:fs'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { collectPage, readPage, splitCell } from '../src/lib/pdfGrid.ts'

let pass = 0, fail = 0
const check = async (name, fn) => { try { await fn(); pass++; console.log('ok  ', name) } catch (e) { fail++; console.log('FAIL', name, '-', e.message) } }

await check('cell text splits into subject and room', () => {
  const a = splitCell('Mathematics in Modern World (Room GA 303)'), b = splitCell('GE Elective-1 (Living in the IT Era) (Room Annex AVR)'), c = splitCell('ON THE JOB TRAINING (500 HOURS)')
  if (a.subjectText !== 'Mathematics in Modern World' || a.roomText !== 'GA 303') throw new Error(JSON.stringify(a))
  if (b.subjectText !== 'GE Elective-1 (Living in the IT Era)' || b.roomText !== 'Annex AVR') throw new Error(JSON.stringify(b))
  if (c.roomText !== null) throw new Error(JSON.stringify(c))
})

const pdf = 'scripts/fixtures/schedule-1st-sem-2026.pdf', exp = 'scripts/fixtures/schedule-1st-sem-2026.expected.json'
if (!existsSync(pdf) || !existsSync(exp)) { console.log('skip: real schedule fixtures are not present (they are git-ignored)') }
else {
  const E = JSON.parse(readFileSync(exp, 'utf8'))
  const task = pdfjs.getDocument({ data: new Uint8Array(readFileSync(pdf)), verbosity: 0 }), doc = await task.promise
  const got = []
  for (let i = 1; i <= doc.numPages; i++) got.push(readPage(i, await collectPage(await doc.getPage(i), pdfjs.OPS)))
  await task.destroy()
  const field = { header: [0, 0], legend: [0, 0], day: [0, 0], time: [0, 0], subject: [0, 0], room: [0, 0] }
  const miss = []
  const tally = (k, ok, what) => { field[k][1]++; if (ok) field[k][0]++; else miss.push(what) }

  E.pages.forEach((ep, i) => {
    const g = got[i]
    tally('header', g.section?.replace(/\s*\W\s*/, '-') === ep.section && g.students === ep.students && g.adviser === ep.adviser, `p${ep.page} header ${g.section}/${g.students}`)
    tally('legend', JSON.stringify(g.legend) === JSON.stringify(ep.legend), `p${ep.page} legend`)
    for (const ec of ep.classes) {
      const days = ec.days ?? [ec.day]
      const gc = g.classes.find((c) => c.days[0] === days[0] && c.start === ec.start)
      const where = `p${ep.page} ${days[0]} ${ec.start}`
      tally('day', gc && gc.days.join() === days.join(), `${where} days ${gc?.days}`)
      tally('time', gc && gc.end === ec.end, `${where} end ${gc?.end} vs ${ec.end}`)
      tally('subject', gc && (ec.kind === 'practicum' ? gc.text === ec.text : gc.subjectText === ec.subject_text), `${where} subject "${gc?.subjectText}"`)
      tally('room', gc && gc.roomText === ec.room_text, `${where} room "${gc?.roomText}"`)
    }
    const extra = g.classes.filter((c) => !ep.classes.some((ec) => (ec.days ?? [ec.day])[0] === c.days[0] && ec.start === c.start))
    for (const x of extra) miss.push(`p${ep.page} extra block ${x.days[0]} ${x.start} "${x.text}"`)
  })
  for (const [k, [ok, n]] of Object.entries(field)) console.log(`     ${k.padEnd(8)} ${ok}/${n} (${((100 * ok) / n).toFixed(1)}%)`)
  const warn = got.flatMap((g) => g.warnings.map((w) => `p${g.page} ${w}`))
  await check('every field matches the expected result (100% on all 25 pages)', () => { if (miss.length) throw new Error(miss.slice(0, 12).join(' | ')) })
  await check('no reader warnings on a clean digital PDF', () => { if (warn.length) throw new Error(warn.slice(0, 6).join(' | ')) })
  await check('each block keeps its position on the page for the side-by-side review', () => {
    for (const g of got) for (const c of g.classes) if (!(c.box.x1 > c.box.x0 && c.box.y1 > c.box.y0 && c.box.y1 <= g.height)) throw new Error(`p${g.page} ${c.cellKey}`)
  })
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
