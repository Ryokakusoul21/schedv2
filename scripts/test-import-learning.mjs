// Stage 12 check: answers saved on the first import are reused on the next one (src/lib/importLearning.ts). Run: node scripts/test-import-learning.mjs
import { existsSync, readFileSync } from 'node:fs'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { collectPage, readPage } from '../src/lib/pdfGrid.ts'
import { buildImport, importNorm } from '../src/lib/importMatch.ts'
import { applyAnswer, issueKey, reviewIssues, SUGGESTABLE } from '../src/lib/importReviewState.ts'
import { aliasesFromRules, autoAnswers, learnedNotes, rulesFromAnswers } from '../src/lib/importLearning.ts'

let pass = 0, fail = 0
const check = async (name, fn) => { try { await fn(); pass++; console.log('ok  ', name) } catch (e) { fail++; console.log('FAIL', name, '-', e.message) } }
const eq = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`\n  got  ${JSON.stringify(a)}\n  want ${JSON.stringify(b)}`) }

const pdf = 'scripts/fixtures/schedule-1st-sem-2026.pdf'
if (!existsSync(pdf)) { console.log('skip: real schedule fixtures are not present (they are git-ignored)'); process.exit(0) }
const rows = [...readFileSync('supabase/real-rooms.sql', 'utf8').matchAll(/\('(G[A-D]-\d{3}|ANNEX-COMPLAB|ANNEX-AVR)', '([A-Z0-9]+)', '([^']+)'/g)]
const refs = rows.map(([, code, short, label]) => ({ id: code, code, short_code: short, name: label }))
const rooms = refs.map((r) => ({ id: r.id, code: r.code, capacity: 55 }))
const task = pdfjs.getDocument({ data: new Uint8Array(readFileSync(pdf)), verbosity: 0 }), doc = await task.promise
const pages = []
for (let i = 1; i <= doc.numPages; i++) pages.push(readPage(i, await collectPage(await doc.getPage(i), pdfjs.OPS)))
await task.destroy()

// First import: the head answers every question (first suggestion when there is one, otherwise keep as printed).
const first = buildImport(pages, refs)
let cs = first.classes
const answers = new Map()
for (let guard = 0; guard < 200; guard++) {
  const open = reviewIssues(pages, cs, first.issues, answers, rooms).open
  if (!open.length) break
  const i = open[0], s = SUGGESTABLE.has(i.code) && i.suggestions[0]
  const r = applyAnswer(cs, i, s ? { type: 'suggestion', value: s } : { type: 'keep' }, rooms)
  cs = r.classes; answers.set(issueKey(i), r.answer)
}
const all1 = reviewIssues(pages, cs, first.issues, new Map(), rooms).all
const savedAliases = [...answers.values()].filter((a) => a.alias).map((a, k) => ({ id: `a${k}`, kind: a.alias.kind, alias: a.alias.alias, alias_norm: importNorm(a.alias.alias), target: a.alias.target, created_at: '2026-11-27T06:00:00Z' }))
const newRules = rulesFromAnswers([...answers.values()], all1, [])
const savedRules = newRules.map((r, k) => ({ id: `r${k}`, rule_text: r.text, rule: r.rule, active: true, created_at: '2026-11-27T06:00:00Z' }))

await check('first import: 46 questions; the answers produce saved names and subjects, and hour rules once per subject', () => {
  eq(all1.length, 46)
  eq(savedAliases.map((a) => a.kind).sort().join(), 'instructor,instructor,subject,subject,subject,subject,subject,subject')
  const hours = newRules.filter((r) => r.rule.kind === 'accept_hours')
  if (new Set(hours.map((r) => JSON.stringify(r.rule))).size !== hours.length) throw new Error('duplicate rules')
  if (!newRules.some((r) => r.rule.kind === 'accept_unscheduled' && r.rule.subject === 'CSC406')) throw new Error('no unscheduled rule')
})

// Second import of the same PDF with what was saved.
const aliases = [...savedAliases, ...aliasesFromRules(savedRules, rooms)]
const second = buildImport(pages, refs, aliases)
const issues2 = reviewIssues(pages, second.classes, second.issues, new Map(), rooms).all
const auto = autoAnswers(issues2, savedRules)
const open2 = issues2.filter((i) => !auto.some((a) => a.key === issueKey(i)))

await check('second import asks far fewer questions: only the ones that are specific to this schedule remain', () => {
  const kinds = [...new Set(open2.map((i) => i.code))].sort()
  eq(kinds, ['instructor_conflict', 'instructor_incomplete', 'room_conflict', 'room_tba'])
  console.log(`     first import 46 questions → second import ${open2.length}`)
  if (open2.length > 25) throw new Error(`${open2.length} still open`)
})
await check('nothing learned is silent: every reused answer is listed with its date', () => {
  const notes = learnedNotes(second.learned, savedAliases, (id) => id)
  eq(notes.length, 8)
  if (!notes.every((n) => n.when === 'Saved answer from Nov 27')) throw new Error(JSON.stringify(notes[0]))
  if (!notes.some((n) => n.text === '"Mr. Calvin Doce" → Mr. Glen Calvin Doce')) throw new Error('Calvin note missing')
  if (!auto.every((a) => a.label === 'Saved answer from Nov 27')) throw new Error('auto label')
})
await check('a switched-off rule is not used, and a room rule changes the room', () => {
  const off = savedRules.map((r) => ({ ...r, active: false }))
  eq(autoAnswers(issues2, off).length, 0)
  const m = buildImport(pages, refs, aliasesFromRules([{ id: 'x', rule_text: '', rule: { kind: 'room_alias', from: 'Annex Complab', to: 'GA-408' }, active: true, created_at: '2026-11-27T06:00:00Z' }], rooms))
  if (m.classes.filter((c) => c.roomText === 'Annex Complab').some((c) => c.roomId !== 'GA-408')) throw new Error('rule not applied')
})
await check('a different hour count for the same subject is still asked (the rule is exact)', () => {
  const r = [{ id: 'z', rule_text: '', rule: { kind: 'accept_hours', subject: 'GVAL1', hours: '1.5 hours' }, active: true, created_at: '2026-11-27T06:00:00Z' }]
  const hit = autoAnswers(issues2, r).map((a) => a.cell_key)
  eq(hit, ['p2:legend:GVAL1'])
})
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
