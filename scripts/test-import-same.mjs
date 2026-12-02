// One answer for the same question everywhere in an import (src/lib/importReviewState.ts). No PDF needed. Run: node scripts/test-import-same.mjs
import assert from 'node:assert/strict'
import { groupQuestion, placeOf } from '../src/lib/importQuestions.ts'
import { applyAnswerToAll, issueKey, sameKey, twinsOf } from '../src/lib/importReviewState.ts'

let pass = 0, fail = 0
const check = (name, fn) => { try { fn(); pass++; console.log('ok  ', name) } catch (e) { fail++; console.log('FAIL', name, '-', e.message.split('\n')[0]) } }

const issue = (page, cell, code, field, value, extra = {}) => ({ page, cell_key: cell, field, severity: 'yellow', code, message: '', extracted_value: value, imported_value: null, suggestions: [], ...extra })
const classes = [1, 2, 3].map((n) => ({ page: n, cellKey: `p${n}:c1`, roomId: null, subjectCode: 'X', subjectTitle: 'X' }))
const rooms = [{ id: 'r1', code: 'GA-310', capacity: 55 }]
const a1 = issue(1, 'p1:c1', 'room_unknown', 'room', 'GA Complab')
const a2 = issue(2, 'p2:c1', 'room_unknown', 'room', 'ga  COMPLAB')
const other = issue(3, 'p3:c1', 'room_unknown', 'room', 'Library')
const h1 = issue(1, 'p1:legend:GVAL1', 'hours_units_mismatch', 'subject', '1.5', { imported_value: '3' })
const h2 = issue(2, 'p2:legend:GVAL1', 'hours_units_mismatch', 'subject', '1.5', { imported_value: '3' })
const h3 = issue(2, 'p2:legend:PATHFIT1', 'hours_units_mismatch', 'subject', '2.5', { imported_value: '2' })
const open = [a1, a2, other, h1, h2, h3]

check('the same printed room text matches across sections, ignoring case and spacing', () => {
  assert.deepEqual(twinsOf(a1, open).map(issueKey), [issueKey(a2)])
})
check('a room answer settles every twin; the lead carries the alias and twins point back to it', () => {
  const r = applyAnswerToAll(classes, a1, { type: 'room', roomId: 'r1' }, rooms, open)
  assert.deepEqual(r.classes.map((c) => c.roomId), ['r1', 'r1', null])
  assert.equal(r.answers.length, 2); assert.ok(r.answers[0].alias); assert.equal(r.answers[1].alias, undefined)
  assert.equal(r.answers[1].resolution.sameAs, r.answers[0].key)
})
check('keeping hours for one subject settles the same subject in other sections, not other subjects', () => {
  const r = applyAnswerToAll(classes, h1, { type: 'keep' }, rooms, open)
  assert.deepEqual(r.answers.map((a) => a.cell_key), ['p1:legend:GVAL1', 'p2:legend:GVAL1'])
  assert.ok(r.answers.every((a) => a.status === 'dismissed'))
})
check('a suggested name only reaches twins that offer the same suggestion', () => {
  const s1 = issue(1, 'p1:c1', 'subject_variant', 'subject', 'Prog 1', { suggestions: ['CP1 Computer Programming 1'] })
  const s2 = issue(2, 'p2:c1', 'subject_variant', 'subject', 'prog 1', { suggestions: ['CP1 Computer Programming 1'] })
  const s3 = issue(3, 'p3:c1', 'subject_variant', 'subject', 'Prog 1', { suggestions: ['CP2 Computer Programming 2'] })
  const r = applyAnswerToAll(classes, s1, { type: 'suggestion', value: 'CP1 Computer Programming 1' }, rooms, [s1, s2, s3])
  assert.deepEqual(r.answers.map((a) => a.cell_key), ['p1:c1', 'p2:c1'])
})
check('clashes, overlaps and capacity are never settled in bulk', () => {
  for (const code of ['room_conflict', 'instructor_conflict', 'section_overlap', 'over_capacity', 'room_missing', 'room_tba']) assert.equal(sameKey(issue(1, 'p1:c1', code, 'room', 'GA-310')), null, code)
})
check('a question with no twins is answered alone', () => {
  const r = applyAnswerToAll(classes, other, { type: 'keep' }, rooms, open)
  assert.equal(r.answers.length, 1)
})

const page = { page: 1, section: 'BSIT - 1A', legend: [{ code: 'GVAL1', title: 'Granby Values 1' }], classes: [] }
const text = (parts) => parts.map((x) => x.t).join('')
check('a grouped room question names the printed text once, without a section or time', () => {
  assert.equal(text(groupQuestion(a1, page)), 'Which room is "GA Complab"? It is not in the room list.')
})
check('a grouped hours question names the subject once', () => {
  assert.match(text(groupQuestion(h1, page)), /^GVAL1 Granby Values 1 meets 1\.5 a week, but it is 3\./)
})
check('clash-type questions have no grouped wording, so they keep their own text', () => {
  assert.equal(groupQuestion(issue(1, 'p1:c1', 'room_conflict', 'room', 'GA-310'), page), null)
})
check('placeOf gives the section and subject for a subject-level question', () => {
  assert.equal(placeOf(h1, page, []), 'BSIT-1A · GVAL1 Granby Values 1')
})

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
