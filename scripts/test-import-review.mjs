// Stage 9 check: answering flagged cells (src/lib/importReviewState.ts) on the real PDF. Run: node scripts/test-import-review.mjs
import { existsSync, readFileSync } from 'node:fs'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { collectPage, readPage } from '../src/lib/pdfGrid.ts'
import { buildImport } from '../src/lib/importMatch.ts'
import { applyAnswer, issueKey, reviewIssues } from '../src/lib/importReviewState.ts'

let pass = 0, fail = 0
const check = async (name, fn) => { try { await fn(); pass++; console.log('ok  ', name) } catch (e) { fail++; console.log('FAIL', name, '-', e.message) } }
const eq = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${JSON.stringify(a)} != ${JSON.stringify(b)}`) }

const pdf = 'scripts/fixtures/schedule-1st-sem-2026.pdf'
if (!existsSync(pdf)) { console.log('skip: real schedule fixtures are not present (they are git-ignored)'); process.exit(0) }
const rows = [...readFileSync('supabase/real-rooms.sql', 'utf8').matchAll(/\('(G[A-D]-\d{3}|ANNEX-COMPLAB|ANNEX-AVR)', '([A-Z0-9]+)', '([^']+)'/g)]
const refs = rows.map(([, code, short, label]) => ({ id: code, code, short_code: short, name: label }))
const caps = refs.map((r) => ({ id: r.id, code: r.code, capacity: r.code === 'GD-302' ? 60 : 55 }))
const task = pdfjs.getDocument({ data: new Uint8Array(readFileSync(pdf)), verbosity: 0 }), doc = await task.promise
const pages = []
for (let i = 1; i <= doc.numPages; i++) pages.push(readPage(i, await collectPage(await doc.getPage(i), pdfjs.OPS)))
await task.destroy()
const m = buildImport(pages, refs)
const start = reviewIssues(pages, m.classes, m.issues, new Map(), caps)
// 52 students fit in 55, so the capacity answer is tested with rooms that hold 50.
const caps50 = caps.map((c) => ({ ...c, capacity: c.code === 'GD-302' ? 60 : 50 }))
const start50 = reviewIssues(pages, m.classes, m.issues, new Map(), caps50)
const find = (code, val) => start.all.find((i) => i.code === code && (val == null || i.extracted_value === val || i.message.includes(val)))

await check('a room clash can move either class: the chosen one changes, the other stays', () => {
  const i = start.all.find((x) => x.code === 'room_conflict'), other = i.suggestions[0], room = (cs, k) => cs.find((c) => c.cellKey === k).roomId
  const a = applyAnswer(m.classes, i, { type: 'room', roomId: 'GA-408' }, caps), b = applyAnswer(m.classes, i, { type: 'room', roomId: 'GA-408', cellKey: other }, caps)
  eq([room(a.classes, i.cell_key), room(a.classes, other) === room(m.classes, other)], ['GA-408', true])
  eq([room(b.classes, other), room(b.classes, i.cell_key) === room(m.classes, i.cell_key)], ['GA-408', true]); eq(b.answer.resolution.moved, other); eq(a.answer.key, b.answer.key)
})
await check('the review opens with every known problem open: 16 must fix and 30 to check', () => { eq([start.red, start.yellow], [16, 30]) })
await check('choosing a suggested subject changes that class and remembers the printed text as an alias', () => {
  const i = find('subject_variant', 'System Admin BSIT 3B')
  const r = applyAnswer(m.classes, i, { type: 'suggestion', value: i.suggestions[0] }, caps)
  eq(r.classes.find((c) => c.cellKey === i.cell_key).subjectCode, 'ITC8')
  eq(r.answer.alias, { kind: 'subject', alias: 'System Admin BSIT 3B', target: 'Systems Administration and Maintenance' })
})
await check('choosing an instructor fixes every class of that subject in the section, and stays learned', () => {
  const i = find('instructor_ambiguous', 'Ms. Juna May Gatchalian')
  const r = applyAnswer(m.classes, i, { type: 'suggestion', value: 'Ms. Joynelyn Gatchalian' }, caps)
  const art = r.classes.filter((c) => c.page === 14 && c.subjectCode === 'GE5')
  if (!art.length || art.some((c) => c.instructor !== 'Ms. Joynelyn Gatchalian')) throw new Error('not applied')
  eq(r.answer.alias.kind, 'instructor')
})
await check('moving a clashing class to a free room clears the clash by itself (checks are re-run)', () => {
  const i = find('room_conflict', 'GA-309')
  const r = applyAnswer(m.classes, i, { type: 'room', roomId: 'GA-408' }, caps)
  const after = reviewIssues(pages, r.classes, m.issues, new Map([[r.answer.key, r.answer]]), caps)
  if (after.all.some((x) => x.code === 'room_conflict' && x.message.includes('GA-309 is used by BSIT-1A'))) throw new Error('clash still listed')
  eq(after.red, start.red - 1)
})
await check('a bigger room for BSIT-1A replaces every small room of that section and clears the capacity problem', () => {
  const i = start50.all.find((x) => x.code === 'over_capacity')
  const r = applyAnswer(m.classes, i, { type: 'room', roomId: 'GD-302' }, caps50)
  const after = reviewIssues(pages, r.classes, m.issues, new Map(), caps50)
  if (after.all.some((x) => x.code === 'over_capacity')) throw new Error('capacity still flagged')
})
await check('"Keep as printed" closes a problem without changing data, and an unknown room is refused', () => {
  const i = find('hours_units_mismatch')
  const r = applyAnswer(m.classes, i, { type: 'keep' }, caps)
  if (r.classes !== m.classes || r.answer.status !== 'dismissed') throw new Error('changed data')
  let refused = false; try { applyAnswer(m.classes, find('room_tba'), { type: 'room', roomId: 'NOPE' }, caps) } catch { refused = true }
  if (!refused) throw new Error('unknown room accepted')
})
await check('answering everything leaves nothing open, so Continue is allowed', () => {
  let cs = m.classes; const answers = new Map()
  for (let guard = 0; guard < 200; guard++) {
    const open = reviewIssues(pages, cs, m.issues, answers, caps).open
    if (!open.length) break
    const r = applyAnswer(cs, open[0], { type: 'keep' }, caps); cs = r.classes; answers.set(issueKey(open[0]), r.answer)
  }
  eq(reviewIssues(pages, cs, m.issues, answers, caps).open.length, 0)
})
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
