// Run against the local Vite dev server. Auth and Supabase responses are isolated fixtures.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = process.env.BASE_URL || 'http://localhost:5173'
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' })
const page = await browser.newPage()
page.setDefaultTimeout(12000)
const errors = []
page.on('pageerror', e => errors.push(e.message))
let role = 'faculty', empty = false, flagged = false
const range = '[2030-01-07T09:00:00+08:00,2030-01-07T10:00:00+08:00)'
const room = (room_id, name, status, building) => ({
  room_id, id: room_id, code: room_id.toUpperCase(), name, status, building, building_id: building === 'Main Building' ? 'b1' : 'b2', capacity: 30, floor: 2,
  floor_id: building === 'Main Building' ? 'f1' : 'f2', active: true, room_type: 'classroom',
  equipment: ['Projector'], instant: status === 'available', reasons: [],
})
const rooms = [
  room('r1', 'Science Lab 2', 'needs_approval', 'Science Building'),
  room('r2', 'Lecture Hall 104', 'occupied', 'Main Building'),
  room('r3', 'Room 311', 'available', 'Main Building'),
]
const buildings = ['Main Building', 'Science Building'].map((name, i) => ({ id: `b${i + 1}`, name, active: true, opens_at: '07:00:00', closes_at: '19:00:00' }))
const floors = buildings.map((building, i) => ({ id: `f${i + 1}`, building_id: building.id, level: 2, name: 'Floor 2' }))
const home = () => page.goto(base)
const main = page.getByRole('main')
const checkWidth = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'horizontal overflow')
try {
  await page.route(/\/src\/lib\/auth\.tsx(\?.*)?$/, route => route.fulfill({
    contentType: 'application/javascript',
    body: `export const AuthProvider=({children})=>children; export const useAuth=()=>({profile:{id:'fixture',full_name:'Prof. Reyes',active:true,roles:['${role}']},loading:false,signedIn:true,has:r=>r==='${role}'});`,
  }))
  await page.route('**/auth/v1/**', route => route.fulfill({ json: {} }))
  await page.route('**/rest/v1/**', route => {
    const url = new URL(route.request().url())
    const endpoint = url.pathname.split('/').pop()
    let data = []
    switch (endpoint) {
      case 'faculty_dashboard':
        data = { department: 'Computer Science', next_booking: empty ? null : { id: 'booking1', room_name: 'Room 311', time_range: range, status: 'confirmed' }, last_photo: flagged ? 'needs_attention' : 'clean', bookings_count: 2, awaiting_approval: 1, checkin_rate: 96 }
        break
      case 'room_status_now': data = empty ? rooms.filter(r => r.status === 'occupied') : rooms; break
      case 'bookings':
        if (url.searchParams.get('select') === 'needs_approval') data = { needs_approval: true }
        else if (url.searchParams.get('id') === 'eq.older') data = [{ id: 'older', title: 'Lab session', rooms: { name: 'Lab 204' }, time_range: range, status: 'completed' }]
        else if (url.searchParams.get('select')?.startsWith('rooms(')) data = [{ rooms: { floor: 2, buildings: { name: 'Main Building' } } }]
        break
      case 'room_photos':
        if (flagged) data = [{ id: 'photo1', booking_id: 'older', rooms: { name: 'Lab 204' }, ai_result: 'needs_attention', human_result: null }]
        break
      case 'buildings': data = buildings; break
      case 'floors': data = floors; break
      case 'rooms': data = rooms; break
      case 'room_day': {
        const date = route.request().postDataJSON().p_date
        data = { date, rooms: rooms.map(r => ({ ...r, opens_at: '07:00:00', closes_at: '19:00:00', available: true, needs_approval: r.status === 'needs_approval' })),
          blocks: date === '2030-01-07' ? [{ room_id: 'r2', starts: '2030-01-07T09:00:00+08:00', ends: '2030-01-07T10:00:00+08:00', kind: 'adhoc', status: 'confirmed', mine: false, title: null }] : [] }
        break
      }
      case 'find_rooms': data = { relaxed_building: false, alternative_times: [], results: rooms.filter(r => r.status !== 'occupied') }; break
      case 'book_room': data = { status: route.request().postDataJSON().p_room === 'r1' ? 'pending' : 'confirmed' }; break
      case 'book_recurring': data = { booked: 3, first_booking_id: 'booking1', skipped: [{ date: '2030-01-14', reason: 'holiday' }] }; break
      case 'unread_notifications': data = 0; break
      case 'head_dashboard': data = { department: 'Computer Science', approvals_waiting: 2, rooms: 3, utilization_pct: 20, flags: 0, schedule: { classes: 0 }, util_by_day: [] }; break
      case 'approval_requests':
        data = ['2030-01-02', '2030-01-01'].map((created_at, index) => ({ id: String(index), respond_by: created_at, bookings: { created_at, status: 'pending', rooms: { name: index ? 'Older request' : 'Newer request' }, profiles: { full_name: 'Prof. Reyes' }, title: 'Lecture', time_range: range } }))
        break
    }
    return route.fulfill({ json: data })
  })
  for (const width of [320, 390, 430, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await home()
    await main.getByText('Main Building · Floor 2').waitFor()
    assert.equal(await main.locator('.room-line').count(), 2)
    assert.match(await main.locator('.room-line').first().innerText(), /Room 311/)
    await checkWidth()
    if (process.env.PREVIEW_DIR && [390, 1440].includes(width)) {
      await mkdir(process.env.PREVIEW_DIR, { recursive: true })
      await page.screenshot({ path: `${process.env.PREVIEW_DIR}/faculty-${width}.png`, fullPage: width >= 1024 })
    }
    await main.getByRole('region', { name: 'Next booking' }).getByRole('link', { name: 'Find a room' }).click()
    await main.getByLabel('Date', { exact: true }).fill('2030-01-07')
    await main.getByLabel('Start time').fill('09:00')
    await main.getByLabel('End time').fill('10:00')
    await main.getByLabel('Seats').fill('25')
    await main.getByRole('button', { name: 'Find rooms' }).click()
    await main.getByText('3 rooms · 2 available').waitFor()
    await checkWidth()
    if (process.env.PREVIEW_DIR && width === 1440) await page.screenshot({ path: `${process.env.PREVIEW_DIR}/room-search.png` })
    await main.getByRole('button', { name: /R3.*Room 311/ }).click()
    await main.getByRole('button', { name: 'Reserve room' }).click()
    const reserve = page.getByRole('dialog', { name: 'Reserve a room' })
    await reserve.getByLabel('Purpose').fill('Lecture')
    await reserve.getByRole('button', { name: 'Confirm booking', exact: true }).click()
    await reserve.getByRole('heading', { name: /Room 311 is booked/ }).waitFor()
    await reserve.getByRole('button', { name: 'View my bookings' }).click()
    assert.ok(page.url().endsWith('/bookings'))
  }
  for (const repeat of ['none', 'weekly']) {
    await page.goto(base + '/book?room=r1&start=2030-01-07T01:00:00Z&end=2030-01-07T02:00:00Z')
    await main.getByLabel('Purpose').fill('Seminar')
    await main.getByLabel('Repeat', { exact: true }).selectOption(repeat)
    await main.getByRole('button', { name: 'Send request' }).click()
    await main.getByRole('heading', { name: 'Request sent for Science Lab 2' }).waitFor()
    if (repeat === 'weekly') await main.getByText('3 dates requested').waitFor()
  }
  flagged = true
  await home()
  await main.locator('a[href="/bookings?booking=older"]').click()
  await main.getByText('Photo: flagged for review').waitFor()
  await main.getByRole('link', { name: 'All my bookings' }).click()
  flagged = false
  empty = true
  await home()
  await main.getByText('You have no upcoming bookings.').waitFor()
  await main.getByText('No rooms are free right now.', { exact: false }).waitFor()
  await main.getByRole('region', { name: 'Next booking' }).getByRole('link', { name: 'Find a room' }).click()
  await main.getByRole('button', { name: 'Ask the assistant' }).click()
  const assistant = page.getByRole('dialog', { name: 'Room booking assistant' })
  await assistant.getByLabel('Describe the room you need').waitFor()
  await assistant.getByRole('button', { name: 'Close' }).click()
  await main.getByLabel('Seats').waitFor()
  role = 'dept_head'
  await page.setViewportSize({ width: 320, height: 800 })
  await home()
  const approvalRows = main.locator('.dh-table tbody tr')
  await approvalRows.first().waitFor()
  assert.match(await approvalRows.first().innerText(), /Older request/)
  await page.getByRole('button', { name: 'More', exact: true }).click()
  await page.getByRole('dialog').getByRole('link', { name: 'Find a room' }).click()
  await main.getByLabel('Seats').waitFor()
  await checkWidth()
  assert.deepEqual(errors, [])
  console.log('PASS faculty timetable, availability, form and assistant, booking and approval receipts, department queue and mobile navigation')
} finally {
  await browser.close()
}
