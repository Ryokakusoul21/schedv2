// Tests for academic-year grouping and date-based active term (src/lib/academic.ts). Run: node scripts/test-academic.mjs
import assert from 'node:assert/strict'
import * as A from '../src/lib/academic.ts'

let pass = 0, fail = 0
const test = (name, fn) => { try { fn(); pass++; console.log('ok  ', name) } catch (e) { fail++; console.log('FAIL', name, '-', e.message.split('\n')[0]) } }
const T = (id, label, s, e, kind = 'semester') => ({ id, kind, label, start_date: s, end_date: e })
const cal = [T('1', 'First Semester', '2026-08-03', '2026-12-18'), T('2', 'Second Semester', '2027-01-11', '2027-05-21'), T('3', 'Summer', '2027-06-07', '2027-07-16'),
  T('x', 'Finals', '2026-12-14', '2026-12-18', 'exam_week')]

test('year runs June to May', () => { assert.equal(A.yearOf('2026-08-03'), 2026); assert.equal(A.yearOf('2027-05-21'), 2026); assert.equal(A.yearOf('2027-06-07'), 2027); assert.equal(A.yearLabel(2026), '2026–2027') })
test('current year switches on its own in June', () => { assert.equal(A.currentYear('2027-05-31'), 2026); assert.equal(A.currentYear('2027-06-01'), 2027) })
test('term containing today is active', () => { assert.deepEqual(A.termsFor(cal, 2026, '2026-11-22').map(t => t.state), ['active', 'upcoming']) })
test('between terms, the next one is marked next', () => { assert.deepEqual(A.termsFor(cal, 2026, '2026-12-25').map(t => t.state), ['ended', 'next']) })
test('active moves automatically on the start date', () => { assert.deepEqual(A.termsFor(cal, 2026, '2027-01-11').map(t => t.state), ['ended', 'active']) })
test('first and last day are inclusive', () => { assert.equal(A.termsFor(cal, 2026, '2026-08-03')[0].state, 'active'); assert.equal(A.termsFor(cal, 2026, '2026-12-18')[0].state, 'active') })
test('summer starting in June belongs to the next year', () => { assert.deepEqual(A.termsFor(cal, 2027, '2027-06-10').map(t => [t.label, t.state]), [['Summer', 'active']]) })
test('years list includes the current year even when empty', () => { assert.deepEqual(A.yearsOf([], '2026-11-22'), [2026]); assert.deepEqual(A.yearsOf(cal, '2026-11-22'), [2026, 2027]) })
test('days between', () => { assert.equal(A.daysBetween('2026-11-22', '2026-12-18'), 26) })

test('terms are kept per level; old terms without a level count as College', () => {
  const lv = [T('c', 'First Semester', '2026-08-03', '2026-12-18'), { ...T('j1', 'First Quarter', '2026-06-15', '2026-08-28'), level: 'junior_high' }, { ...T('j2', 'Second Quarter', '2026-09-01', '2026-11-30'), level: 'junior_high' }]
  assert.deepEqual(A.termsFor(lv, 2026, '2026-11-22', 'college').map(t => t.id), ['c'])
  assert.deepEqual(A.termsFor(lv, 2026, '2026-11-22', 'junior_high').map(t => [t.id, t.state]), [['j1', 'ended'], ['j2', 'active']])
  assert.deepEqual(A.termsFor(lv, 2026, '2026-11-22', 'elementary'), [])
})
test('every level has its standard terms', () => { assert.equal(A.LEVELS.length, 5); assert.deepEqual(A.LEVELS[0].terms, ['First Semester', 'Second Semester', 'Summer']); assert.equal(A.LEVELS[4].terms.length, 4) })

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
