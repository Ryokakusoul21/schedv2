// Isolated browser checks for the room directory, timeline and booking assistant. Mocks auth and API.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' })
const base = process.env.BASE_URL || 'http://localhost:5173'
const out = 'artifacts/room-timeline'
await mkdir(out, { recursive: true })

const room = (id, code, name, extra = {}) => ({ id, code, name, room_type: 'classroom', capacity: 40, building: 'Building A', building_code: 'A', opens_at: '07:00:00', closes_at: '19:00:00', available: true, needs_approval: false, ...extra })
const rooms = [room('r1', 'GA-303', 'Lecture room'), room('r2', 'GA-304', 'Chemistry laboratory', { needs_approval: true, capacity: 35 }), room('r3', 'GD-201', 'Speech laboratory', { available: false, capacity: 20, building: 'Building D', building_code: 'D' })]
let extraInventory = false
const extraRooms = Array.from({ length: 6 }, (_, i) => room(`extra${i}`, `GA-40${i + 1}`, `Room ${i + 4}`))
const allRooms = () => extraInventory ? [...rooms, ...extraRooms] : rooms
const buildings = ['A', 'D'].map(code => ({ id: code, code, name: `Building ${code}`, active: true, opens_at: '07:00:00', closes_at: '19:00:00' }))
const floors = [['A', 3], ['A', 4], ['D', 2]].map(([building_id, level]) => ({ id: `${building_id}${level}`, building_id, level, name: `Floor ${level}` }))
const catalog = () => allRooms().map(x => ({ ...x, active: true, building_id: x.building_code, floor_id: x.code.slice(1, 2) + x.code.slice(3, 4), floor: Number(x.code[3]),
  equipment: x.id === 'r1' ? ['projector'] : [], accessible: x.id === 'r1' }))
const at = (d, hm) => `${d}T${hm}:00+08:00`
const day = (d) => ({
  date: d, rooms: allRooms(),
  blocks: d !== '2026-11-24' ? [] : [
    { room_id: 'r1', starts: at(d, '07:00'), ends: at(d, '09:00'), kind: 'class', status: 'confirmed', mine: false, title: null },
    { room_id: 'r2', starts: at(d, '13:00'), ends: at(d, '14:00'), kind: 'adhoc', status: 'confirmed', mine: true, title: 'Faculty meeting' },
    { room_id: 'r2', starts: at(d, '15:00'), ends: at(d, '16:00'), kind: 'adhoc', status: 'pending', mine: false, title: 'Private title' },
  ],
})
const found = (id, name, instant) => ({ room_id: id, name, building_id: 'A', building: 'Building A', capacity: 40, floor: 3, equipment: ['projector'], room_type: 'classroom', instant, score: 1, reasons: [] })

const errors = []
const bookings = []
let role = 'faculty'
let assistantUnavailable = false
const page = await browser.newPage()
page.setDefaultTimeout(10000)
page.on('pageerror', (e) => errors.push(e.message))
await page.clock.setFixedTime(new Date('2026-11-24T02:00:00Z')) // 10:00 AM Manila, Tuesday
await page.route(/\/src\/lib\/auth\.tsx(\?.*)?$/, (r) => r.fulfill({ contentType: 'application/javascript',
  body: `export const AuthProvider=({children})=>children;export const useAuth=()=>({profile:{id:'fixture',full_name:'Fixture User',active:true,roles:['${role}']},loading:false,signedIn:true,has:r=>r==='${role}'});` }))
await page.route('**/auth/v1/**', (r) => r.fulfill({ json: {} }))
await page.route('**/functions/v1/nlp-booking', (r) => {
  const { message } = r.request().postDataJSON()
  if (assistantUnavailable) return r.fulfill({ status: 503, json: { code: 'ai_unavailable', error: 'Assistant unavailable.' } })
  if (message === 'A room for a thesis defense') return r.fulfill({ json: { type: 'clarify', question: 'When do you need the room?' } })
  const recurring = message.includes('every Wednesday')
  return r.fulfill({ json: { type: 'query', summary: '30 people, Wednesday 2:00 to 4:00 PM, projector', notes: [],
    query: { start: at('2026-11-25', '14:00'), end: at('2026-11-25', '16:00'), capacity: 30, equipment: ['projector'], accessible: false, building_id: null, room_type: null, purpose: 'Thesis defense', repeat: recurring ? 'weekly' : 'none', until: recurring ? '2026-12-09' : null } } })
})
await page.route('**/rest/v1/**', (r) => {
  const name = new URL(r.request().url()).pathname.split('/').pop()
  if (name === 'buildings') return r.fulfill({ json: buildings })
  if (name === 'floors') return r.fulfill({ json: floors })
  if (name === 'rooms') return r.fulfill({ json: catalog() })
  if (name === 'room_day') return r.fulfill({ json: day(r.request().postDataJSON().p_date) })
  if (name === 'find_rooms') return r.fulfill({ json: { results: [found('r2', 'Chemistry laboratory', false), found('r1', 'Lecture room', true), ...Array.from({ length: 6 }, (_, i) => found(`extra${i}`, `Room ${i + 4}`, true))], relaxed_building: false, alternative_times: [] } })
  if (name === 'room_status_now') return r.fulfill({ json: allRooms().map((x) => ({ room_id: x.id, name: x.name, building: x.building, capacity: x.capacity, status: !x.available ? 'unavailable' : x.needs_approval ? 'needs_approval' : 'available', free_until: null })) })
  if (name === 'book_room') {
    const args = r.request().postDataJSON()
    bookings.push(args)
    return r.fulfill({ json: { status: args.p_room === 'r2' ? 'pending' : 'confirmed' } })
  }
  if (name === 'book_recurring') {
    bookings.push(r.request().postDataJSON())
    return r.fulfill({ json: { series_id: 'series1', booked: 3, first_booking_id: 'booking1', skipped: [] } })
  }
  if (name === 'bookings' && new URL(r.request().url()).searchParams.get('select') === 'needs_approval') return r.fulfill({ json: { needs_approval: false } })
  return r.fulfill({ json: name === 'unread_notifications' ? 0 : [] })
})

const main = page.getByRole('main')
const openCalendar = () => main.getByRole('button', { name: 'Timeline', exact: true }).click()
const visit = async () => { await page.goto(base + '/book'); await openCalendar(); await main.locator('.rt-grid, .rt-cards').first().waitFor() }
const track = (code) => main.getByRole('gridcell', { name: `${code} free times` })
const xAt = async (code, hhmm) => { const b = await track(code).boundingBox(); const [h, m] = hhmm.split(':').map(Number); return { x: b.x + ((h * 60 + m - 420) / 720) * b.width + 3, y: b.y + b.height / 2 } }
const clickAt = async (code, hhmm) => { const p = await xAt(code, hhmm); await page.mouse.click(p.x, p.y) }
const pick = main.locator('.rt-pick')
const noOverflow = async (w) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `page overflows sideways at ${w}px`)

try {
  // Layout at every width, light and dark.
  for (const theme of ['light', 'dark']) {
    await page.addInitScript((t) => localStorage.setItem('rw-theme', t), theme)
    for (const w of [320, 390, 430, 768, 1440]) {
      await page.setViewportSize({ width: w, height: 900 })
      await visit()
      if (w <= 640) assert.equal(await main.locator('.rt-card').count(), 3, 'phone shows room cards')
      else assert.equal(await main.getByRole('row').count(), 4, 'header plus three rooms')
      if (theme === 'dark') assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark')
      await noOverflow(w)
      if ([390, 1440].includes(w)) await page.screenshot({ path: `${out}/${theme}-${w}.png`, fullPage: true, animations: 'disabled' })
    }
  }
  await page.addInitScript(() => localStorage.setItem('rw-theme', 'light'))

  // Phone: free-time chips start after now, tapping one selects up to an hour; week view lists full day names.
  await page.setViewportSize({ width: 390, height: 900 })
  await visit()
  const card = (code) => main.locator('.rt-card').filter({ hasText: code })
  const gaps = async code => (await card(code).locator('.rt-gap:not(.is-want)').allInnerTexts()).map(text => text.replace(/\s+/g, ' '))
  assert.deepEqual(await gaps('GA-303'), ['10 AM free until 7 PM'])
  assert.deepEqual(await gaps('GA-304'), ['10 AM free until 1 PM', '2 PM free until 3 PM', '4 PM free until 7 PM'])
  assert.match(await card('GD-201').locator('.book-tag').innerText(), /^Unavailable$/)
  assert.equal(await card('GD-201').locator('.rt-gap').count(), 0)
  await card('GA-304').getByRole('button', { name: /from 2 PM to 3 PM/ }).click()
  assert.match(await pick.innerText(), /GA-304.*2 PM – 3 PM/s)
  await page.screenshot({ path: `${out}/phone-cards-390.png`, fullPage: true, animations: 'disabled' })
  await main.getByRole('button', { name: 'Week', exact: true }).click()
  await main.locator('.rt-day').first().waitFor()
  const dayNames = await main.locator('.rt-day-name').allInnerTexts()
  assert.equal(dayNames.length, 6)
  assert.match(dayNames[0], /^Monday November 23/)
  assert.ok(dayNames.every((n) => /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday) /.test(n)), 'full day names')
  await noOverflow(390)
  await page.screenshot({ path: `${out}/phone-week-390.png`, fullPage: true, animations: 'disabled' })
  await page.setViewportSize({ width: 320, height: 900 }); await noOverflow(320)
  await main.locator('.rt-day').nth(2).click()
  await main.getByText('Wednesday, November 25').waitFor()

  // Desktop week grid: percentages per room and day, click opens that day.
  await page.setViewportSize({ width: 1440, height: 900 })
  await visit()
  await main.getByRole('button', { name: 'Week', exact: true }).click()
  await main.locator('.rt-week').waitFor()
  assert.match(await main.locator('.rt-date-pick span').innerText(), /^Week of November 23$/)
  assert.equal(await main.locator('.rt-week thead th').count(), 7, 'room column plus Monday to Saturday')
  assert.equal(await main.getByRole('button', { name: /GA-304, Tuesday November 24: 17% booked/ }).count(), 1) // 2 of 12 hours
  assert.equal(await main.getByRole('button', { name: /GD-201, Tuesday November 24: unavailable/ }).count(), 1)
  await page.screenshot({ path: `${out}/week-1440.png`, animations: 'disabled' })
  await main.getByRole('button', { name: 'Next week' }).click()
  assert.match(await main.locator('.rt-date-pick span').innerText(), /^Week of November 30$/)
  await main.getByRole('button', { name: /GA-303, Monday November 30/ }).click()
  await main.getByRole('button', { name: 'Today' }).click()
  await track('GA-303').waitFor()

  // Privacy: other people's bookings show only their kind; own booking shows its title.
  const blocks = await main.locator('.rt-block').allInnerTexts()
  assert.deepEqual(blocks, ['Class', 'Faculty meeting', 'Booked'])
  assert.equal(await main.locator('.rt-block.is-pending').count(), 1)
  assert.equal(await main.locator('.rt-now').count(), 3, 'now line in every row')

  // Click picks one hour; clicks on the past, on a booking or on an unavailable room pick nothing.
  await clickAt('GA-303', '08:00'); assert.equal(await pick.count(), 0, 'busy slot selectable')
  const details = main.getByRole('complementary', { name: 'Room details' })
  await details.getByText('Reservation on the timeline').waitFor()
  await details.getByRole('button', { name: 'Close room details' }).click()
  await clickAt('GA-303', '09:00'); assert.equal(await pick.count(), 0, 'past slot selectable')
  await clickAt('GD-201', '12:00'); assert.equal(await pick.count(), 0, 'unavailable room selectable')
  await clickAt('GA-303', '11:00')
  assert.match(await pick.innerText(), /GA-303.*11 AM – 12 PM/s)
  assert.match(await pick.innerText(), /Instant/)

  // Click right before a booking is clamped to it.
  await clickAt('GA-304', '12:30')
  assert.match(await pick.innerText(), /12:30 PM – 1 PM/)
  assert.match(await pick.innerText(), /Needs approval/)

  // Drag picks a custom range in 30-minute steps.
  const a = await xAt('GA-303', '14:00'), b = await xAt('GA-303', '15:30')
  await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 6 }); await page.mouse.up()
  assert.match(await pick.innerText(), /2 PM – 4 PM/)
  await page.screenshot({ path: `${out}/selection-1440.png`, animations: 'disabled' })

  // Continue carries the timeline slot into the room details and existing confirmation.
  await pick.getByRole('button', { name: 'Continue' }).click()
  await details.getByRole('button', { name: 'Reserve room' }).click()
  const reserve = page.getByRole('dialog', { name: 'Reserve a room' })
  await reserve.getByRole('button', { name: 'Confirm booking' }).waitFor()
  await reserve.getByRole('button', { name: 'Back' }).click()
  await details.getByRole('button', { name: 'Close room details' }).click()
  assert.equal(await main.getByLabel('Start time').inputValue(), '14:00')
  assert.equal(await main.getByLabel('End time').inputValue(), '16:00')

  // The floor plan picker is the default for both roles and filters stay in place across views.
  const launcher = main.getByRole('button', { name: 'Ask the assistant' })
  const dialog = page.getByRole('dialog', { name: 'Room booking assistant' })
  const composer = dialog.getByLabel('Describe the room you need')
  for (const account of ['faculty', 'dept_head']) {
    role = account
    const faculty = account === 'faculty'
    const width = faculty ? 1440 : 320
    await page.setViewportSize({ width, height: 900 })
    await page.goto(base + '/book')
    await main.getByRole('button', { name: 'Find rooms' }).waitFor()
    await main.getByRole('heading', { name: 'Choose a campus' }).waitFor()
    assert.equal(await main.getByRole('button', { name: 'Floor directory' }).count() + await main.getByRole('button', { name: 'Room list' }).count(), 0)
    assert.equal(await main.getByRole('grid').count(), 0)
    assert.equal(await composer.count(), 0)
    await noOverflow(width)
    await page.screenshot({ path: `${out}/directory-${width}.png`, animations: 'disabled' })
    await main.getByRole('button', { name: /^Building A/ }).click()
    await main.getByRole('button', { name: /^Floor 3/ }).click()
    await main.getByText('Floor plan not published').waitFor()
    await main.getByLabel('Start time').fill('13:00')
    await main.getByLabel('End time').fill('14:00')
    const chemistry = main.getByRole('button', { name: /GA-304.*Chemistry/ })
    await chemistry.click()
    await details.getByText('Occupied', { exact: true }).waitFor()
    await details.getByText('Reservations on this day').click()
    await details.getByText('Faculty meeting').waitFor()
    assert.equal(await details.getByText('Private title').count(), 0)
    assert.equal(await details.getByRole('button', { name: /Reserve room|Request approval/ }).count(), 0)
    await main.getByLabel('Start time').fill('15:00')
    await main.getByLabel('End time').fill('16:00')
    await details.getByText('Pending approval', { exact: true }).waitFor()
    await main.getByLabel('Start time').fill('14:00')
    await main.getByLabel('End time').fill('15:00')
    await details.getByText('Approval required', { exact: true }).waitFor()
    await details.getByRole('button', { name: 'Request approval' }).click()
    await reserve.getByLabel('Purpose').fill('Department meeting')
    await reserve.getByRole('button', { name: 'Send request' }).click()
    await reserve.getByRole('heading', { name: /Request sent for GA-304/ }).waitFor()
    assert.equal(bookings.at(-1).p_room, 'r2')
    assert.equal(bookings.at(-1).p_start, at('2026-11-24', '14:00'))
    await reserve.getByRole('button', { name: 'Close' }).click()
    await details.getByRole('button', { name: 'Close room details' }).click()
    await main.getByText('More filters').click()
    await main.getByRole('button', { name: 'projector' }).click()
    await main.getByLabel('Wheelchair accessible').check()
    await openCalendar()
    await main.locator(faculty ? '.rt-row:not(.rt-row--head)' : '.rt-card').first().waitFor()
    assert.equal(await main.locator(faculty ? '.rt-row:not(.rt-row--head)' : '.rt-card').count(), 1)
    await main.getByRole('button', { name: 'Floor plan', exact: true }).click()
    await main.getByText('Floor plan not published').waitFor()
    assert.equal(await main.getByLabel('Building', { exact: true }).inputValue(), 'A')
    assert.equal(await main.getByLabel('Floor', { exact: true }).inputValue(), 'A3')
    assert.equal(await main.getByLabel('Start time').inputValue(), '14:00')
    assert.equal(await main.locator('.floor-plan-unplaced button').count(), 1)
    await main.locator('.floor-plan-unplaced button').click()
    await details.getByText('40 seats', { exact: true }).waitFor()
    await details.getByText('projector', { exact: true }).waitFor()
    await page.screenshot({ path: `${out}/directory-details-${width}.png`, animations: 'disabled' })
    await details.getByRole('button', { name: 'Close room details' }).click()
    await main.getByRole('button', { name: 'Free now', exact: true }).click()
    await main.getByText('Free right now').waitFor()
    await main.getByRole('button', { name: 'Book room Lecture room' }).waitFor()
    assert.equal(await main.locator('.book-room-row').count(), 1)
    await main.getByRole('button', { name: 'Free now', exact: true }).click()
    await main.getByLabel('Date', { exact: true }).fill('2026-11-25')
    await main.getByRole('button', { name: 'Find rooms' }).click()
    await main.locator('.directory-summary').waitFor()
    assert.equal(await main.locator('.floor-plan-unplaced button').count(), 1)
    await launcher.click()
    await composer.waitFor()
    assert.match(await composer.inputValue(), /November 25, 2026/)
    assert.equal(await composer.evaluate(el => el === document.activeElement), true)
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'detached' })
    assert.equal(await launcher.evaluate(el => el === document.activeElement), true)

    await launcher.click()
    await composer.fill('A room for a thesis defense')
    await composer.press('Enter')
    await dialog.getByText('When do you need the room?').waitFor()
    await composer.fill('30 people tomorrow 2–4 PM with a projector')
    await composer.press('Enter')
    await dialog.getByRole('heading', { name: '8 rooms available' }).waitFor()
    const order = await dialog.locator('.book-room-row h3').allInnerTexts()
    assert.deepEqual(order, ['Chemistry laboratory', 'Lecture room', 'Room 4'])
    assert.equal(await page.locator('.rt').count(), 0)
    await noOverflow(width)
    await page.screenshot({ path: `${out}/assistant-${width}.png`, animations: 'disabled' })

    const bookingCount = bookings.length
    await dialog.getByRole('button', { name: faculty ? 'Request approval for Chemistry laboratory' : 'Book room Lecture room' }).click()
    assert.equal(await dialog.getByLabel('Purpose').inputValue(), 'Thesis defense')
    assert.equal(bookings.length, bookingCount, 'review must not write a booking')
    assert.equal(new URL(page.url()).pathname, '/book')
    assert.equal(new URL(page.url()).search, '')
    await dialog.getByRole('button', { name: faculty ? 'Send request' : 'Confirm booking' }).click()
    await dialog.getByRole('heading', { name: faculty ? 'Request sent for Chemistry laboratory' : 'Lecture room is booked' }).waitFor()
    assert.deepEqual(bookings.at(-1), {
      p_room: faculty ? 'r2' : 'r1', p_start: at('2026-11-25', '14:00'), p_end: at('2026-11-25', '16:00'),
      p_title: 'Thesis defense', p_source: 'nlp', p_attendees: 30,
    })
    await dialog.getByRole('button', { name: 'View my bookings' }).click()
    await page.waitForURL('**/bookings')
  }

  extraInventory = true
  await page.goto(base + '/book')
  await main.getByRole('button', { name: /^Building A/ }).click()
  await main.getByRole('button', { name: /^Floor 4/ }).click()
  await main.locator('.floor-plan-unplaced button').first().waitFor()
  assert.equal(await main.locator('.floor-plan-unplaced button').count(), 6)

  // A recurring request prefills the review and uses the existing series confirmation.
  await page.goto(base + '/book')
  await launcher.click()
  await composer.fill('A room every Wednesday from 2 to 4 PM for the next three weeks')
  await composer.press('Enter')
  await dialog.getByRole('button', { name: 'Book room Lecture room' }).click()
  assert.equal(await dialog.getByLabel('Repeat', { exact: true }).inputValue(), 'weekly')
  assert.equal(await dialog.getByLabel('Repeat until').inputValue(), '2026-12-09')
  await dialog.getByRole('button', { name: 'Confirm all dates' }).click()
  await dialog.getByText('3 dates booked').waitFor()
  assert.equal(bookings.at(-1).p_pattern, 'weekly')
  assert.equal(bookings.at(-1).p_until, '2026-12-09')
  assert.equal(bookings.at(-1).p_source, 'nlp')

  // Time-only links still search for the requested slot when the page opens.
  await page.goto(base + '/book?' + new URLSearchParams({ start: at('2026-11-25', '08:30'), end: at('2026-11-25', '09:30') }))
  await main.locator('.directory-summary').waitFor()
  assert.equal(await main.getByLabel('Start time').inputValue(), '08:30')
  assert.equal(await main.getByLabel('End time').inputValue(), '09:30')

  assistantUnavailable = true
  await page.goto(base + '/book')
  await launcher.click()
  await composer.fill('Find a room tomorrow from 2 to 4 PM')
  await composer.press('Enter')
  await dialog.getByRole('button', { name: 'Search by date and time' }).click()
  await dialog.waitFor({ state: 'detached' })
  await main.getByRole('button', { name: 'Find rooms' }).waitFor()

  assert.deepEqual(errors, [])
  console.log('room timeline browser checks passed')
} finally {
  await browser.close()
}
