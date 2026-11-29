// Tests for the logic behind the merged Buildings / Rooms screens (src/lib/campus.ts). No browser needed.
// Run: node scripts/test-ui.mjs
import assert from 'node:assert/strict'
import * as C from '../src/lib/campus.ts'

let pass = 0, fail = 0
const test = async (name, fn) => { try { await fn(); pass++; console.log('ok  ', name) } catch (e) { fail++; console.log('FAIL', name, '-', e.message.split('\n')[0]) } }

const B = (o) => ({ id: 'b1', code: 'GA', name: 'Building A', location: 'Main campus, facing the quadrangle', purpose: 'academic', status: 'operational', opens_at: '07:00:00', closes_at: '19:00:00', photo_path: null, active: true, ...o })
const F = (o) => ({ id: 'f1', building_id: 'b1', level: 1, name: 'Ground Floor', ...o })
const R = (o) => ({ id: 'r1', code: 'GA-302', short_code: 'ABCDE', name: 'Biology laboratory', building_id: 'b1', floor_id: 'f1', floor: 3, capacity: 35, equipment: ['projector', 'air conditioning'], accessible: false,
  owner_department_id: null, designation: 'shared', status: 'available', under_maintenance: false, active: true, room_type: 'laboratory', reference_photo_path: null, ...o })
const D = [{ id: 'd1', name: 'College of Informatics and Computing Sciences', head_id: null, deputy_id: null }, { id: 'd2', name: 'Education', head_id: null, deputy_id: null }]

const buildings = [B({}), B({ id: 'b2', code: 'GB', name: 'Building B', purpose: 'science_technology', location: 'East wing' }), B({ id: 'b3', code: 'GC', name: 'Building C', status: 'limited' }), B({ id: 'b4', code: 'GD', name: 'Old', active: false })]
const floors = [F({}), F({ id: 'f2', level: 2, name: 'Second Floor' }), F({ id: 'f3', building_id: 'b2' }), F({ id: 'f4', building_id: 'b3' })]
const rooms = [
  R({ id: 'r1' }), R({ id: 'r2', code: 'GA-303', name: 'Lecture room', room_type: 'lecture_hall', capacity: 40, designation: 'department', owner_department_id: 'd1', floor_id: 'f2' }),
  R({ id: 'r3', code: 'GA-304', name: 'Closed lab', status: 'maintenance', capacity: 20 }), R({ id: 'r4', code: 'GA-305', name: 'New room', designation: 'unassigned', capacity: 10 }),
  R({ id: 'r5', code: 'GA-099', name: 'Archived room', active: false, capacity: 99 }), R({ id: 'r6', code: 'GB-101', name: 'Chem lab', building_id: 'b2', floor_id: 'f3', capacity: 30 }),
]

// ============================ labels and summaries ============================
await test('labels: friendly names for every value, unknown values pass through', () => {
  assert.equal(C.purposeLabel('science_technology'), 'Science and technology'); assert.equal(C.typeLabel('laboratory'), 'Science laboratory'); assert.equal(C.typeLabel('computer_lab'), 'Computer laboratory')
  assert.equal(C.roomStatusLabel('maintenance'), 'Under maintenance'); assert.equal(C.buildingStatusLabel('operational'), 'Operational'); assert.equal(C.typeLabel('weird'), 'weird')
  assert.equal(C.fmtHours('07:00:00', '19:00:00'), '7:00 AM to 7:00 PM'); assert.equal(C.fmtHours('08:30', '12:00'), '8:30 AM to 12:00 PM'); assert.equal(C.fmtHours('00:00', '23:59'), '12:00 AM to 11:59 PM')
})
await test('a room is OPEN only when active, available and designated', () => {
  assert.equal(C.roomIsOpen(R({})), true)
  for (const o of [{ active: false }, { status: 'maintenance' }, { status: 'unavailable' }, { designation: 'unassigned' }]) assert.equal(C.roomIsOpen(R(o)), false, JSON.stringify(o))
})
await test('designation label: department name, General / Shared, or Unassigned', () => {
  assert.equal(C.designationLabel(R({ designation: 'department', owner_department_id: 'd2' }), D), 'Education'); assert.equal(C.designationLabel(R({}), D), 'General / Shared')
  assert.equal(C.designationLabel(R({ designation: 'unassigned' }), D), 'Unassigned'); assert.equal(C.designationLabel(R({ designation: 'department', owner_department_id: 'gone' }), D), 'Department')
})
await test('statsFor: counts only active rooms; "not open" counts closed, unavailable and unassigned', () => {
  const s = C.statsFor(buildings[0], floors, rooms)
  assert.deepEqual(s, { rooms: 4, floors: 2, seats: 105, notOpen: 2 }) // r1 35 + r2 40 + r3 20 + r4 10 (r5 archived)
})
await test('summarize: ignores archived buildings; "fully operational" needs Operational status AND every room open', () => {
  const s = C.summarize(buildings, floors, rooms)
  assert.equal(s.buildings, 3); assert.equal(s.floors, 4); assert.equal(s.rooms, 5); assert.equal(s.seats, 135)
  assert.equal(s.operational, 1)      // only Building B (A has closed rooms, C is "limited")
  assert.equal(s.notOpenRooms, 2)
  assert.deepEqual(C.summarize([], [], []), { buildings: 0, floors: 0, rooms: 0, seats: 0, operational: 0, notOpenRooms: 0 })
})

// ============================ search, filters, sorting ============================
await test('filterBuildings: by building name/code/location, by a ROOM inside it, purpose and status; archived never shown', () => {
  const ids = (f) => C.filterBuildings(buildings, rooms, { q: '', purpose: '', status: '', ...f }).map((b) => b.id).join()
  assert.equal(ids({}), 'b1,b2,b3'); assert.equal(ids({ q: 'east' }), 'b2'); assert.equal(ids({ q: 'gc' }), 'b3'); assert.equal(ids({ q: 'chem' }), 'b2'); assert.equal(ids({ q: 'GA-303' }), 'b1')
  assert.equal(ids({ q: 'archived room' }), '', 'archived rooms are not searchable'); assert.equal(ids({ purpose: 'science_technology' }), 'b2'); assert.equal(ids({ status: 'limited' }), 'b3'); assert.equal(ids({ q: 'old' }), '')
  assert.equal(ids({ q: '  QUADRANGLE ' }), 'b1,b3', 'case, spaces and location'); assert.equal(ids({ q: 'zzz' }), '')
})
await test('sortBuildings: by code, name, rooms and seats (largest first), without changing the input', () => {
  const stats = new Map(buildings.map((b) => [b.id, C.statsFor(b, floors, rooms)]))
  const live = buildings.filter((b) => b.active); const copy = [...live]
  assert.equal(C.sortBuildings(live, 'code', stats).map((b) => b.id).join(), 'b1,b2,b3'); assert.equal(C.sortBuildings(live, 'rooms', stats)[0].id, 'b1')
  assert.equal(C.sortBuildings(live, 'seats', stats)[0].id, 'b1'); assert.equal(C.sortBuildings([live[2], live[0]], 'name', stats)[0].id, 'b1'); assert.deepEqual(live, copy)
  const numeric = [B({ id: 'x', code: 'B10' }), B({ id: 'y', code: 'B2' })]; assert.equal(C.sortBuildings(numeric, 'code', new Map())[0].id, 'y', 'B2 sorts before B10')
})
await test('filterRooms: text, department, status and archive switch', () => {
  const ids = (f) => C.filterRooms(rooms.filter((r) => r.building_id === 'b1'), { q: '', dept: '', status: 'all', showArchived: false, ...f }, D).map((r) => r.id).join()
  assert.equal(ids({}), 'r1,r2,r3,r4'); assert.equal(ids({ showArchived: true }), 'r1,r2,r3,r4,r5'); assert.equal(ids({ status: 'maintenance' }), 'r3'); assert.equal(ids({ status: 'available' }), 'r1,r2,r4')
  assert.equal(ids({ dept: 'd1' }), 'r2'); assert.equal(ids({ dept: 'shared' }), 'r1,r3'); assert.equal(ids({ dept: 'unassigned' }), 'r4'); assert.equal(ids({ q: 'lecture' }), 'r2'); assert.equal(ids({ q: 'projector' }), 'r1,r2,r3,r4')
  assert.equal(ids({ q: 'informatics' }), 'r2', 'search finds the department name'); assert.equal(ids({ q: 'under maintenance' }), 'r3'); assert.equal(ids({ q: 'ga-30' }), 'r1,r2,r3,r4')
})

// ============================ CSV export ============================
await test('csvCell: quotes, commas, newlines, and spreadsheet FORMULA INJECTION is neutralised', () => {
  assert.equal(C.csvCell('plain'), 'plain'); assert.equal(C.csvCell('a,b'), '"a,b"'); assert.equal(C.csvCell('say "hi"'), '"say ""hi"""'); assert.equal(C.csvCell('two\nlines'), '"two\nlines"'); assert.equal(C.csvCell(null), ''); assert.equal(C.csvCell(35), '35')
  for (const evil of ['=HYPERLINK("http://evil","click")', '+1+1', '-2+3', '@SUM(A1)', '\tcmd']) assert.ok(C.csvCell(evil).replace(/^"/, '').startsWith("'"), 'not neutralised: ' + evil)
  assert.equal(C.csvCell('Building-A'), 'Building-A', 'a dash inside text is fine')
})
await test('toCsv: BOM for Excel, CRLF rows', () => { const s = C.toCsv([['a', 'b'], [1, 'x,y']]); assert.ok(s.startsWith('﻿')); assert.equal(s.slice(1), 'a,b\r\n1,"x,y"\r\n') })
await test('buildingsCsv and roomsCsv: right columns, archived flagged, department names resolved, equipment joined', () => {
  const stats = new Map(buildings.map((b) => [b.id, C.statsFor(b, floors, rooms)]))
  const lines = C.buildingsCsv(buildings.filter((b) => b.active), stats).replace('﻿', '').trim().split('\r\n')
  assert.equal(lines[0], 'Code,Building,Location,Purpose,Status,Floors,Rooms,Seats,Opens,Closes'); assert.equal(lines.length, 4); assert.ok(lines[1].startsWith('GA,Building A,"Main campus, facing the quadrangle",Academic,Operational,2,4,105,07:00,19:00'))
  const rl = C.roomsCsv(buildings[0], floors, rooms, D).replace('﻿', '').trim().split('\r\n')
  assert.equal(rl[0], 'Building,Floor,Room number,Room name,Type,Seats,Status,Designation,Equipment,Archived'); assert.equal(rl.length, 6)
  assert.ok(rl.some((l) => l.includes('GA-303') && l.includes('College of Informatics and Computing Sciences'))); assert.ok(rl.some((l) => l.includes('GA-099') && l.endsWith(',Yes'))); assert.ok(rl.some((l) => l.includes('projector; air conditioning')))
})

// ============================ CSV room import ============================
const ctx = { buildings, floors, rooms, departments: D }
const table = (...rows) => [['building', 'floor', 'room_number', 'room_name', 'seats', 'type', 'status', 'designation', 'equipment'], ...rows]
await test('import: a good row becomes a validated room (building by code, floor by number, type and status by label, department by name)', () => {
  const [r] = C.rowsFromRoomTable(table(['GA', '3', 'ga-310', 'Computer laboratory 1', '30', 'Computer laboratory', 'Available', 'College of Informatics and Computing Sciences', 'Projector; Air conditioning; 40 computers']), ctx)
  assert.deepEqual(r.problems, []); assert.deepEqual(r.value, { code: 'GA-310', name: 'Computer laboratory 1', building_id: 'b1', floor: 3, capacity: 30, room_type: 'computer_lab', status: 'available', designation: 'department', owner_department_id: 'd1', equipment: ['projector', 'air conditioning', '40 computers'], accessible: false })
})
await test('import: floor names, building names, shared, unassigned and blank designation', () => {
  const rows = C.rowsFromRoomTable(table(['building a', 'Second Floor', 'N-1', 'x', '10', '', '', 'General / Shared', ''], ['GB', 'ground floor', 'N-2', 'x', '10', 'Lecture hall', 'Unavailable', '', ''], ['GA', '2', 'N-3', 'x', '10', '', '', 'Unassigned', '']), ctx)
  assert.deepEqual(rows.map((r) => [r.problems.length, r.value?.floor, r.value?.designation, r.value?.status, r.value?.room_type]), [[0, 2, 'shared', 'available', 'classroom'], [0, 1, 'unassigned', 'unavailable', 'lecture_hall'], [0, 2, 'unassigned', 'available', 'classroom']])
})
await test('import: every kind of bad row is explained and produces NO room', () => {
  const bad = [
    [['XX', '1', 'A-1', 'n', '5', '', '', '', ''], /Building “XX” was not found/], [['', '1', 'A-1', 'n', '5', '', '', '', ''], /Building is missing/], [['GA', 'roof', 'A-1', 'n', '5', '', '', '', ''], /Could not read the floor/],
    [['GA', '1', '', 'n', '5', '', '', '', ''], /Room number is missing/], [['GA', '1', 'bad number!', 'n', '5', '', '', '', ''], /letters, numbers and dashes/], [['GA', '1', 'GA-302', 'n', '5', '', '', '', ''], /already exists/],
    [['GA', '1', 'A-9', '', '5', '', '', '', ''], /Room name is missing/], [['GA', '1', 'A-9', 'n', '0', '', '', '', ''], /Seats must be/], [['GA', '1', 'A-9', 'n', 'many', '', '', '', ''], /Seats must be/],
    [['GA', '1', 'A-9', 'n', '5', 'spaceship', '', '', ''], /Unknown room type/], [['GA', '1', 'A-9', 'n', '5', '', 'haunted', '', ''], /Unknown status/], [['GA', '1', 'A-9', 'n', '5', '', '', 'Wizardry', ''], /Department “Wizardry” was not found/],
  ]
  for (const [row, re] of bad) { const [r] = C.rowsFromRoomTable(table(row), ctx); assert.equal(r.value, null, row.join('|')); assert.match(r.problems.join(' / '), re, row.join('|')) }
})
await test('import: duplicates inside the same file are caught; blank lines skipped; line numbers match the file', () => {
  const rows = C.rowsFromRoomTable(table(['GA', '1', 'DUP-1', 'a', '5', '', '', '', ''], ['', '', '', '', '', '', '', '', ''], ['GA', '1', 'dup-1', 'b', '5', '', '', '', '']), ctx)
  assert.equal(rows.length, 2); assert.equal(rows[0].line, 2); assert.equal(rows[1].line, 4); assert.equal(rows[0].problems.length, 0); assert.match(rows[1].problems.join(), /already exists/); assert.equal(rows[1].value, null)
})
await test('import: works without a header row, and the template itself imports cleanly', async () => {
  const noHead = C.rowsFromRoomTable([['GA', '1', 'NH-1', 'No header', '12', 'Classroom', 'Available', 'Shared', 'whiteboard']], ctx); assert.deepEqual(noHead[0].problems, []); assert.equal(noHead[0].value.designation, 'shared')
  const { parseCsv } = await import('../supabase/functions/_shared/schedule.ts')
  const tctx = { ...ctx, buildings: [B({ code: 'MAIN', id: 'bm' })], floors: [], rooms: [], departments: [...D, { id: 'd3', name: 'Computer Science', head_id: null, deputy_id: null }] }
  const rows = C.rowsFromRoomTable(parseCsv(C.ROOM_IMPORT_TEMPLATE), tctx)
  assert.equal(rows.length, 2); assert.deepEqual(rows.map((r) => r.problems), [[], []]); assert.equal(rows[0].value.floor, 3); assert.equal(rows[1].value.floor, 1); assert.equal(rows[1].value.designation, 'shared')
})
await test('floorLevelFromText: numbers, names of real floors, standard words; nonsense -> null', () => {
  const fl = [F({ level: 7, name: 'Roof Deck' })]
  assert.equal(C.floorLevelFromText('Roof Deck', fl), 7); assert.equal(C.floorLevelFromText('3', fl), 3); assert.equal(C.floorLevelFromText('Third Floor', fl), 3); assert.equal(C.floorLevelFromText('Ground', fl), 1); assert.equal(C.floorLevelFromText('basement', fl), 0)
  assert.equal(C.floorLevelFromText('', fl), null); assert.equal(C.floorLevelFromText('the moon', fl), null)
})

// ============================ room timetable layout ============================
await test('weeks: Monday start in Manila calendar terms; navigation; Sunday optional', () => {
  assert.equal(C.weekStart('2031-07-09'), '2031-07-07'); assert.equal(C.weekStart('2031-07-07'), '2031-07-07'); assert.equal(C.weekStart('2031-07-13'), '2031-07-07')   // Wed, Mon, Sun
  assert.equal(C.shiftWeek('2031-07-07', 1), '2031-07-14'); assert.equal(C.shiftWeek('2031-07-07', -1), '2031-06-30'); assert.equal(C.weekDays('2031-07-07').length, 6); assert.equal(C.weekDays('2031-07-07', true)[6], '2031-07-13')
})
await test('layoutBlocks: percentages inside opening hours, Manila time (a UTC instant just after midnight UTC is morning in Manila), clipping', () => {
  // 09:00-10:00 Manila on Mon 7 July = 01:00-02:00 UTC. Hours 07:00-19:00 (720 min): top = 120/720, height = 60/720.
  const [a] = C.layoutBlocks([{ starts: '2031-07-07T01:00:00+00:00', ends: '2031-07-07T02:00:00+00:00', kind: 'class', status: 'confirmed' }], '07:00:00', '19:00:00')
  assert.equal(a.day, '2031-07-07'); assert.ok(Math.abs(a.top - (120 / 720) * 100) < 1e-9); assert.ok(Math.abs(a.height - (60 / 720) * 100) < 1e-9); assert.equal(a.from, '09:00'); assert.equal(a.to, '10:00')
  const late = C.layoutBlocks([{ starts: '2031-07-07T10:00:00+00:00', ends: '2031-07-07T13:00:00+00:00', kind: 'adhoc', status: 'confirmed' }], '07:00', '19:00')   // 18:00-21:00 Manila: clipped at 19:00
  assert.equal(late[0].to, '19:00'); assert.ok(Math.abs(late[0].top + late[0].height - 100) < 1e-9)
  assert.deepEqual(C.layoutBlocks([{ starts: '2031-07-07T12:00:00+00:00', ends: '2031-07-07T13:00:00+00:00', kind: 'adhoc', status: 'confirmed' }], '07:00', '19:00'), [], 'entirely after closing is dropped')
  assert.deepEqual(C.layoutBlocks([{ starts: '2031-07-07T15:00:00+00:00', ends: '2031-07-07T17:00:00+00:00', kind: 'adhoc', status: 'confirmed' }], '07:00', '19:00'), [], 'crossing midnight Manila is not placed')
})

await test('floorName and nextLevel: suggestions match the database naming', () => {
  assert.deepEqual([1, 2, 3, 10, 0, -1, 11].map(C.floorName), ['Ground Floor', 'Second Floor', 'Third Floor', 'Tenth Floor', 'Basement', 'Basement 2', 'Floor 11'])
  assert.equal(C.nextLevel([]), 1); assert.equal(C.nextLevel([{ level: 1 }, { level: 4 }, { level: 2 }]), 5)
})

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
