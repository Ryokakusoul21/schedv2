// Stage 10 check: every flagged cell of the real PDF becomes one clear question (src/lib/importQuestions.ts). Run: node scripts/test-import-questions.mjs
import { existsSync, readFileSync } from 'node:fs'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { collectPage, readPage } from '../src/lib/pdfGrid.ts'
import { buildImport } from '../src/lib/importMatch.ts'
import { reviewIssues } from '../src/lib/importReviewState.ts'
import { questionFor } from '../src/lib/importQuestions.ts'

let pass = 0, fail = 0
const check = async (name, fn) => { try { await fn(); pass++; console.log('ok  ', name) } catch (e) { fail++; console.log('FAIL', name, '-', e.message) } }
const eq = (a, b) => { if (a !== b) throw new Error(`\n  got  ${a}\n  want ${b}`) }

const pdf = 'scripts/fixtures/schedule-1st-sem-2026.pdf'
if (!existsSync(pdf)) { console.log('skip: real schedule fixtures are not present (they are git-ignored)'); process.exit(0) }
const rows = [...readFileSync('supabase/real-rooms.sql', 'utf8').matchAll(/\('(G[A-D]-\d{3}|ANNEX-COMPLAB|ANNEX-AVR)', '([A-Z0-9]+)', '([^']+)'/g)]
const refs = rows.map(([, code, short, label]) => ({ id: code, code, short_code: short, name: label }))
const caps = refs.map((r) => ({ id: r.id, code: r.code, capacity: 55 }))
const task = pdfjs.getDocument({ data: new Uint8Array(readFileSync(pdf)), verbosity: 0 }), doc = await task.promise
const pages = []
for (let i = 1; i <= doc.numPages; i++) pages.push(readPage(i, await collectPage(await doc.getPage(i), pdfjs.OPS)))
await task.destroy()
const m = buildImport(pages, refs)
const issues = reviewIssues(pages, m.classes, m.issues, new Map(), caps).all
const text = (q) => q.parts.map((x) => x.t).join('')
const qs = issues.map((i) => ({ i, q: questionFor(i, pages.find((p) => p.page === i.page), m.classes, (id) => id) }))

await check('all 46 problems become a question that ends with "?" and names the section', () => {
  eq(qs.length, 46)
  for (const { i, q } of qs) {
    const s = text(q), sec = pages.find((p) => p.page === i.page).section.replace(/\s*[–-]\s*/, '-')
    if (!s.endsWith('?') || !s.startsWith(sec)) throw new Error(`${i.code}: ${s}`)
  }
})
await check('no question shows a blank, "undefined", "null" or a doubled space', () => {
  for (const { i, q } of qs) { const s = text(q); if (/undefined|null|\s{2}|""|: \.|, ,/.test(s) || q.parts.some((x) => x.b && !x.t.trim())) throw new Error(`${i.code}: ${s}`) }
})
await check('every question has at least one answer, and none has two with the same label', () => {
  for (const { i, q } of qs) { const l = q.actions.map((a) => a.label); if (!l.length || new Set(l).size !== l.length) throw new Error(`${i.code}: ${l}`) }
})
await check('wording of the main kinds reads plainly', () => {
  const pick = (code, has) => text(qs.find(({ i, q }) => i.code === code && text(q).includes(has)).q)
  eq(pick('room_conflict', 'GA-309'), 'BSIT-2F, Fri 1:00–2:00, Understanding the Self: it is in GA-309, but BSIT-1A Civic Welfare Training Services -1 also uses it, 11:00–2:00. Move this class to another room, or keep it?')
  eq(pick('instructor_ambiguous', 'Gatchalian'), 'BSIT-2F: "Ms. Juna May Gatchalian" mixes two names. Who teaches GE5 Art Appreciation?')
  eq(pick('instructor_variant', 'Calvin'), 'BSCS-3A, CSC6 Automata Theory and Formal Language: is "Mr. Calvin Doce" the same person as Mr. Glen Calvin Doce?')
  eq(pick('subject_variant', 'System Admin'), 'BSIT-3B, Sat 4:00–5:00, the PDF says "System Admin BSIT 3B". Is this ITC8 Systems Administration and Maintenance?')
  const caps50 = caps.map((c) => ({ ...c, capacity: 50 }))
  const cap = reviewIssues(pages, m.classes, m.issues, new Map(), caps50).all.find((i) => i.code === 'over_capacity')
  eq(text(questionFor(cap, pages.find((p) => p.page === cap.page), m.classes, (id) => id)), 'BSIT-1A has 52 students, but GA-303, GA-309, GA-310 hold 50. Pick a bigger room for those classes, or keep it?')
  eq(pick('room_tba', 'TBA'), 'BSIT-4A, Sat 7:00–10:00, Capstone Project and Research 2: the room is TBA. Choose one now, or keep it as TBA (not booked)?')
})
await check('the answer buttons match what can fix each kind', () => {
  const kinds = (code) => [...new Set(qs.filter(({ i }) => i.code === code).flatMap(({ q }) => q.actions.map((a) => a.kind)))].sort().join()
  eq(kinds('room_conflict'), 'keep,room'); eq(kinds('instructor_ambiguous'), 'keep,suggestion'); eq(kinds('hours_units_mismatch'), 'keep'); eq(kinds('subject_variant'), 'keep,suggestion')
})
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
