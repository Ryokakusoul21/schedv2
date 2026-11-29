// Tests for the printed table rows (src/lib/printRows.ts). Run: node scripts/test-print-rows.mjs
import assert from 'node:assert/strict'
import * as P from '../src/lib/printRows.ts'

let pass = 0, fail = 0
const test = (name, fn) => { try { fn(); pass++; console.log('ok  ', name) } catch (e) { fail++; console.log('FAIL', name, '-', e.message.split('\n')[0]) } }
const f3 = { id: 'f3', name: 'Third Floor', level: 3 }, f4 = { id: 'f4', name: 'Fourth Floor', level: 4 }, f9 = { id: 'f9', name: 'Ninth Floor', level: 9 }
const room = (floorId, code, seats, active = true) => ({ floorId, code, detail: 'Lecture room', assignment: 'Shared', seats, status: 'Available', active })

test('floors come lowest first and rooms in natural order', () => {
  const g = P.floorGroups([f4, f3], [room('f4', 'GA-401', 50), room('f3', 'GA-310', 50), room('f3', 'GA-302', 50), room('f3', 'GA-1000', 50)])
  assert.deepEqual(g.map(x => x.floor.id), ['f3', 'f4'])
  assert.deepEqual(g[0].rooms.map(r => r.code), ['GA-302', 'GA-310', 'GA-1000'])
})
test('floors with nothing to print are left out', () => {
  assert.deepEqual(P.floorGroups([f3, f9], [room('f3', 'A', 1)]).map(g => g.floor.id), ['f3'])
})
test('seats count active rooms only; archived rooms still print', () => {
  const [g] = P.floorGroups([f3], [room('f3', 'A', 40), room('f3', 'B', 30, false)])
  assert.equal(g.rooms.length, 2); assert.equal(g.seats, 40)
})
test('rows: floor heading, rooms, floor subtotal, then a grand total', () => {
  const rows = P.roomRows(P.floorGroups([f3, f4], [room('f3', 'A', 50), room('f3', 'B', 50), room('f4', 'C', 50)]))
  assert.deepEqual(rows.map(r => r.kind), ['group', 'row', 'row', 'subtotal', 'group', 'row', 'subtotal', 'total'])
  assert.deepEqual(rows[3].cells, ['', '2 rooms', '', 100, '']); assert.deepEqual(rows[6].cells, ['', '1 room', '', 50, ''])
  assert.deepEqual(rows[7].cells, ['Total', '3 rooms', '', 150, ''])
})
test('no rooms means no rows, so the sheet shows its empty message', () => { assert.deepEqual(P.roomRows([]), []); assert.deepEqual(P.buildingRows([]), []) })
test('a room name loses its leading code', () => {
  assert.equal(P.nameWithoutCode('GA-303', 'GA-303 Lecture room'), 'Lecture room')
  assert.equal(P.nameWithoutCode('GA-303', 'ga-303 - Lecture room'), 'Lecture room')
  assert.equal(P.nameWithoutCode('GA-303', 'Lecture room'), 'Lecture room')
  assert.equal(P.nameWithoutCode('GA-303', 'GA-303'), 'GA-303')
})
test('buildings: one row each and a total', () => {
  const b = (code, floors, rooms, seats) => ({ code, name: 'Building ' + code, purpose: 'Academic', status: 'Operational', floors, rooms, seats, hours: '7:00 AM to 7:00 PM' })
  const rows = P.buildingRows([b('A', 2, 11, 550), b('B', 1, 6, 300)])
  assert.deepEqual(rows.map(r => r.kind), ['row', 'row', 'total'])
  assert.deepEqual(rows[2].cells, ['Total', '2 buildings', '', '', 3, 17, 850, ''])
})

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
