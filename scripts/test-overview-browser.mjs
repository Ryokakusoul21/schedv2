// Isolated fixtures; no live authentication or database writes.
// PLAYWRIGHT_MODULE may point at an external installation. Requires npm run dev.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = process.env.BASE_URL || 'http://localhost:5173'
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome', headless: true })
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(12000)
  let mode = 'normal', role = 'registrar', requests = 0
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  const buildings = ['Annex', 'Main Building', 'Science Center'].map((name, i) => ({ id: `b${i + 1}`, name, code: `B${i + 1}`, active: true, location: 'Main campus', purpose: 'academic', status: 'operational', opens_at: '07:00:00', closes_at: '19:00:00', photo_path: null }))
  const rooms = [1, 2, 3].map((n, i) => ({ id: `r${n}`, code: `ANX-10${n}`, name: 'Lecture Room', active: true, building_id: i < 2 ? 'b1' : 'b2', floor_id: 'f1', capacity: i === 2 ? 0 : 30, designation: i === 0 ? 'shared' : i === 1 ? 'department' : 'unassigned', owner_department_id: i === 1 ? 'd1' : null, status: i === 2 ? 'maintenance' : 'available' }))
  const departments = ['Engineering', 'Science', 'Arts'].map((name, i) => ({ id: `d${i + 1}`, name }))
  const hours = Array(24).fill(0); hours[0] = 1; hours[9] = 12; hours[13] = 8; hours[23] = 2
  await page.route(/\/src\/lib\/auth\.tsx(\?.*)?$/, route => route.fulfill({ contentType: 'application/javascript', body: `export const AuthProvider=({children})=>children;export const useAuth=()=>({profile:{id:'fixture',full_name:'Super Admin',roles:['${role}'],active:true},loading:false,signedIn:true,has:r=>r==='${role}',profileError:null});` }))
  await page.route('**/auth/v1/**', r => r.fulfill({ json: {} }))
  await page.route('**/rest/v1/**', async route => {
    const name = new URL(route.request().url()).pathname.split('/').pop()
    let data = []
    const empty = mode === 'empty'
    if (name === 'registrar_dashboard') {
      requests++
      if (mode === 'loading') await new Promise(resolve => setTimeout(resolve, 2000))
      if (mode === 'error') return route.fulfill({ status: 500, json: { message: 'Overview unavailable' } })
      data = { buildings: empty ? 0 : 3, rooms: empty ? 0 : 3, departments: empty ? 0 : 3, shared_rooms: empty ? 0 : 2, peak_hours: mode === 'missing' ? null : empty || mode === 'no-activity' ? Array(24).fill(0) : hours, util_by_building: empty ? [] : buildings.map((b, i) => ({ name: b.name, pct: i === 0 ? 45 : 0 })), least_used: [], attention: { maintenance: empty ? 0 : 1, overdue_approvals: 0, shared_flags: 0 } }
    }
    if (name === 'buildings') data = empty ? [] : mode === 'long' ? buildings.map(b => ({ ...b, name: b.name + ' Science and Technology Academic Research Campus Building' })) : buildings
    if (name === 'rooms') {
      if (mode === 'references-error') return route.fulfill({ status: 500, json: { message: 'Room inventory unavailable' } })
      data = empty ? [] : mode === 'partial-inventory' ? rooms.slice(0, 1) : rooms
    }
    if (name === 'departments') data = empty ? [] : departments
    if (name === 'room_utilization') {
      if (mode === 'utilization-error') return route.fulfill({ status: 500, json: { message: 'Usage unavailable' } })
      data = empty ? [] : mode === 'missing-utilization' ? [{ room_id: 'r1', pct: 60 }] : [{ room_id: 'r1', pct: 60 }, { room_id: 'r2', pct: 15 }, { room_id: 'r3', pct: 0 }]
    }
    if (name === 'room_status_now') data = empty ? [] : rooms.map((r, i) => ({ room_id: r.id, status: i === 0 ? 'occupied' : 'available' }))
    if (name === 'unread_notifications') data = 3
    if (name === 'admin_dashboard') data = { active_users: 12, awaiting_role: 2, by_role: { admin: 1, registrar: 1, dept_head: 2, faculty: 8 }, recent: [] }
    await route.fulfill({ json: data })
  })
  await mkdir('artifacts/overview-redesign', { recursive: true })
  const visit = async () => { await page.goto(base); if (mode !== 'loading') await page.waitForLoadState('networkidle') }
  const noOverflow = async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  for (const width of [320, 390, 768, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 1080 }); await visit()
    await page.getByRole('heading', { name: 'Campus overview', exact: true }).waitFor()
    assert.equal(await page.locator('.overview-stat').count(), 4)
    assert.equal(await page.locator('.activity-bars button').count(), 24)
    await noOverflow()
    await page.screenshot({ path: `artifacts/overview-redesign/${width}.png`, fullPage: true, animations: 'disabled' })
    console.log(`PASS overview layout ${width}px`)
  }
  assert.equal(await page.locator('.overview-room-table tbody tr').count(), 3)
  assert.equal(await page.locator('.overview-alert-table tbody tr').count(), 4)
  assert.match(await page.locator('.overview-live-summary').innerText(), /1 of 3 active rooms occupied now/)
  assert.match(await page.locator('.activity-insight').innerText(), /Busiest start hour: 9:00 AM.*12 bookings/)
  await page.getByRole('link', { name: 'Review rooms under maintenance', exact: true }).click(); await page.waitForURL('**/buildings'); await visit()
  assert.equal(await page.locator('.overview-room-table tbody tr').first().getByRole('rowheader').innerText(), 'ANX-103\nLecture Room')
  await page.getByRole('button', { name: '9:00 AM: 12 bookings', exact: true }).focus()
  await page.getByRole('tooltip').filter({ hasText: '9:00 AM' }).waitFor()
  await page.keyboard.press('Escape'); assert.equal(await page.getByRole('tooltip').count(), 0)
  await page.getByRole('button', { name: '12:00 AM: 1 booking', exact: true }).click()
  await page.getByRole('tooltip').filter({ hasText: '12:00 AM' }).waitFor()
  await page.getByLabel('Sort building utilization').selectOption('name')
  assert.equal(await page.locator('.overview-building-row').first().locator('a').innerText(), 'Annex')
  await page.getByLabel('Sort building utilization').selectOption('usage')
  await page.getByLabel('Open profile menu').click()
  await page.locator('.shell-profile-menu').getByRole('link', { name: 'Change password' }).waitFor()
  await page.keyboard.press('Escape')
  assert.equal(await page.getByLabel('Open profile menu').evaluate(e => e === document.activeElement), true)
  const before = requests
  await page.getByRole('button', { name: 'Refresh dashboard' }).click(); await page.waitForLoadState('networkidle'); assert(requests > before)
  await page.getByRole('link', { name: 'Notifications, 3 unread' }).click(); await page.waitForURL('**/notifications')
  await visit(); await page.locator('.overview-stat').first().click(); await page.waitForURL('**/buildings')
  await page.setViewportSize({ width: 390, height: 844 }); await visit()
  const tableRegion = page.getByRole('region', { name: 'Room usage table. Scroll horizontally to see all columns.' })
  await tableRegion.focus(); await page.keyboard.press('ArrowRight')
  await page.waitForFunction(() => document.querySelector('.overview-table-wrap').scrollLeft > 0)
  await noOverflow()
  await page.getByRole('button', { name: 'Open menu', exact: true }).click()
  await page.getByRole('dialog', { name: 'RoomWise menu' }).getByRole('link', { name: 'Departments', exact: true }).click(); await page.waitForURL('**/departments')
  console.log('PASS room ID joins, keyboard/touch chart tooltips, sorting, profile dropdown/Escape, refresh, notifications, statistics navigation, mobile sidebar')
  for (mode of ['empty', 'no-activity', 'missing', 'references-error', 'partial-inventory', 'utilization-error', 'missing-utilization', 'long', 'loading', 'error']) {
    await visit()
    if (mode === 'empty' || mode === 'no-activity') { await page.getByText('No booking activity yet', { exact: true }).waitFor(); assert.equal(await page.locator('.activity-bars button').count(), 0) }
    if (mode === 'empty') await page.getByText('All clear', { exact: true }).waitFor()
    if (mode === 'missing') await page.getByText('Booking activity unavailable', { exact: true }).waitFor()
    if (mode === 'partial-inventory') { await page.getByText('Room inventory is incomplete', { exact: true }).waitFor(); assert.equal(await page.locator('.overview-room-table').count(), 0) }
    if (mode === 'references-error') { await page.getByText('Some facility checks are unavailable.', { exact: false }).waitFor(); assert.equal(await page.getByText('All clear', { exact: true }).count(), 0) }
    if (mode === 'utilization-error') await page.getByText('Room usage details could not be loaded.', { exact: false }).waitFor()
    if (mode === 'missing-utilization') assert.equal(await page.locator('.overview-room-table tbody tr').count(), 1)
    if (mode === 'loading') await page.getByRole('status', { name: 'Loading overview' }).waitFor()
    if (mode === 'error') await page.getByText('Overview unavailable', { exact: true }).waitFor()
    await noOverflow(); await page.screenshot({ path: `artifacts/overview-redesign/state-${mode}.png`, fullPage: true, animations: 'disabled' })
    console.log(`PASS ${mode} state`)
  }
  mode = 'normal'; role = 'admin'; await visit()
  await page.getByText('Active users', { exact: true }).waitFor()
  assert.equal(await page.getByRole('link', { name: 'Buildings', exact: true }).count(), 0)
  await noOverflow(); console.log('PASS admin-only workspace keeps existing role boundaries')
  assert.deepEqual(errors, []); console.log('PASS no browser runtime errors; no live service writes')
} finally { await browser.close() }
