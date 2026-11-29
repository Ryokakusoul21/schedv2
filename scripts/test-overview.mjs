// node scripts/test-overview.mjs; no backend required.
import assert from 'node:assert/strict'
import { activityTotal, facilityIssues, leastUsedRooms, occupancySummary, validPercent } from '../src/lib/overview.ts'
assert.equal(activityTotal(undefined), null)
assert.equal(activityTotal([]), null)
assert.equal(activityTotal(Array(24).fill(null)), null)
assert.equal(activityTotal(Array(24).fill(0)), 0)
assert.equal(activityTotal(Array(24).fill(2)), 48)
assert.equal(activityTotal([...Array(23).fill(0), -1]), null)
assert.equal(validPercent(0), true)
assert.equal(validPercent(100), true)
assert.equal(validPercent(NaN), false)
assert.equal(validPercent(101), false)
const room = (id, extra = {}) => ({ id, code: id, name: 'Same name', active: true, building_id: 'b1', floor_id: 'f1', capacity: 30, designation: 'department', owner_department_id: 'd1', ...extra })
const rooms = [room('r1'), room('r2', { designation: 'shared', owner_department_id: null }), room('r3', { active: false, building_id: 'b2' }), room('r4', { capacity: 0 }), room('r5', { designation: 'unassigned', owner_department_id: null })]
const issues = facilityIssues([{ id: 'b1', active: true }, { id: 'b2', active: true }, { id: 'b3', active: false }], rooms, [{ id: 'd1' }, { id: 'd2' }])
assert.deepEqual(issues.emptyBuildings.map(b => b.id), ['b2'])
assert.deepEqual(issues.incompleteRooms.map(r => r.id), ['r4', 'r5'])
assert.deepEqual(issues.unassignedDepartments.map(d => d.id), ['d2'])
assert.deepEqual(leastUsedRooms(rooms, new Map([['r1', 12], ['r2', 0], ['r3', 0], ['r4', NaN]])).map(r => r.id), ['r2', 'r1'])
assert.equal(rooms[0].id, 'r1', 'sorting does not mutate source data')
console.log('PASS missing/zero/invalid hourly data, percentage bounds, archived rooms, facility checks, duplicate room names, missing utilization, and immutable sorting')

const liveRooms = [{ id: 'r1', active: true }, { id: 'r2', active: true }, { id: 'r3', active: false }]
assert.equal(occupancySummary(liveRooms, undefined), null)
assert.equal(occupancySummary(liveRooms, [{ room_id: 'r1', status: 'available' }]), null)
assert.equal(occupancySummary(liveRooms, [{ room_id: 'r1', status: 'occupied' }, { room_id: 'r1', status: 'occupied' }]), null)
assert.equal(occupancySummary(liveRooms, [{ room_id: 'r1', status: 'occupied' }, { room_id: 'r2', status: 'unknown' }]), null)
assert.deepEqual(occupancySummary(liveRooms, [{ room_id: 'r1', status: 'occupied' }, { room_id: 'r2', status: 'needs_approval' }, { room_id: 'r3', status: 'occupied' }]), { occupied: 1, total: 2 })
assert.deepEqual(occupancySummary(liveRooms, [{ room_id: 'r1', status: 'available' }, { room_id: 'r2', status: 'unavailable' }]), { occupied: 0, total: 2 })
assert.deepEqual(occupancySummary([], []), { occupied: 0, total: 0 })
console.log('PASS measured zero occupancy, inactive rooms, missing/duplicate/unknown live readings')
