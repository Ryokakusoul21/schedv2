import assert from 'node:assert/strict'
import { parseRange, fmtRange } from '../src/lib/format.ts'

for (const [offset, hour] of [['+00', '06'], ['+00:00', '06'], ['+08', '14'], ['+08:00', '14']]) {
  const range = `["2026-11-23 ${hour}:00:00${offset}","2026-11-23 ${hour}:30:00${offset}")`
  const { start, end } = parseRange(range)
  assert.equal(start.toISOString(), '2026-11-23T06:00:00.000Z')
  assert.equal(end.toISOString(), '2026-11-23T06:30:00.000Z')
  assert.match(fmtRange(range), /Nov 23/)
  assert.match(fmtRange(range), /2:00/)
  assert.doesNotMatch(fmtRange(range), /Invalid Date/)
}
assert.throws(() => parseRange('not a range'), /bad range/)
assert.throws(() => parseRange('["invalid","invalid")'), /bad range/)
// Booking confirmation constructs an unquoted range from ISO form values.
const formRange = '[2026-11-23T14:00:00+08:00,2026-11-23T16:00:00+08:00)'
assert.equal(parseRange(formRange).start.toISOString(), '2026-11-23T06:00:00.000Z')
assert.match(fmtRange(formRange), /4:00/)
console.log('7 date-format cases passed (PostgreSQL and form ranges, invalid input).')
