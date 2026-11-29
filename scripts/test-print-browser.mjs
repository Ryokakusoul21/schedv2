// Print and PDF layout (PrintSheet): needs the dev server at http://127.0.0.1:5173 and PLAYWRIGHT_MODULE, like the other browser tests.
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
const out = 'artifacts/print'
mkdirSync(out, { recursive: true })
const BASE = process.env.BASE_URL || 'http://127.0.0.1:5173'

const CIC = 'College of Informatics and Computing Sciences', EDU = 'College of Education', CBA = 'College of Business and Accountancy'
const depts = [{ id: 'd1', name: CIC }, { id: 'd2', name: EDU }, { id: 'd3', name: CBA }]
const B = [
  { id: 'bA', code: 'A', name: 'Building A', location: '', purpose: 'academic', status: 'operational', opens_at: '07:00:00', closes_at: '19:00:00', photo_path: null, active: true },
  { id: 'bB', code: 'B', name: 'Building B', location: '', purpose: 'academic', status: 'operational', opens_at: '07:00:00', closes_at: '19:00:00', photo_path: null, active: true },
]
const floors = [
  { id: 'a3', building_id: 'bA', level: 3, name: 'Third Floor' }, { id: 'a4', building_id: 'bA', level: 4, name: 'Fourth Floor' },
  { id: 'b2', building_id: 'bB', level: 2, name: 'Second Floor' },
]
const mk = (code, floor, fid, bid, name, type, dept, extra = {}) => ({
  id: code, code, short_code: code.replace('G', '').replace('-', ''), name, building_id: bid, floor_id: fid, floor, capacity: 50, equipment: [], accessible: false,
  owner_department_id: dept ? dept : null, designation: dept ? 'department' : 'unassigned', status: 'available', under_maintenance: !dept, active: true, room_type: type, reference_photo_path: null, ...extra })
const rooms = [
  mk('GA-302', 3, 'a3', 'bA', 'GA-302 Biology laboratory', 'laboratory', null), mk('GA-303', 3, 'a3', 'bA', 'Lecture room', 'lecture_hall', 'd1'),
  mk('GA-304', 3, 'a3', 'bA', 'Chemistry laboratory', 'laboratory', null), mk('GA-309', 3, 'a3', 'bA', 'Lecture room', 'lecture_hall', 'd1'),
  mk('GA-310', 3, 'a3', 'bA', 'Computer laboratory 1', 'computer_lab', 'd1'),
  ...['GA-401', 'GA-402', 'GA-403', 'GA-404', 'GA-407'].map((c, i) => mk(c, 4, 'a4', 'bA', 'Lecture room', 'lecture_hall', i === 1 ? 'd3' : 'd1')),
  mk('GA-408', 4, 'a4', 'bA', 'Lecture room', 'lecture_hall', 'd2'),
  ...['GB-201', 'GB-202'].map((c) => mk(c, 2, 'b2', 'bB', 'Lecture room', 'lecture_hall', 'd3')),
]

const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome', headless: true })
try {
  const page = await browser.newPage(); page.setDefaultTimeout(15000)
  const errors = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.route(/\/src\/lib\/auth\.tsx(\?.*)?$/, (r) => r.fulfill({ contentType: 'application/javascript', body: `export const AuthProvider=({children})=>children;export const useAuth=()=>({profile:{id:'fixture',full_name:'Cecilia Robles',roles:['registrar'],active:true},loading:false,signedIn:true,has:r=>r==='registrar',profileError:null});` }))
  await page.route('**/rest/v1/**', (r) => {
    const n = new URL(r.request().url()).pathname.split('/').pop()
    const data = n === 'buildings' ? B : n === 'floors' ? floors : n === 'rooms' ? rooms : n === 'departments' ? depts : n === 'unread_notifications' ? 0 : []
    return r.fulfill({ json: data })
  })
  await page.route('**/auth/v1/**', (r) => r.fulfill({ json: {} }))

  // ---- building page: collapse a floor and filter nothing, then print ----
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto(`${BASE}/buildings/bA`)
  await page.getByRole('button', { name: /Third Floor/ }).waitFor()
  await page.getByRole('button', { name: /Third Floor/ }).click() // collapsed on screen
  const screenRows = await page.locator('.bd-table tbody tr').count()
  assert.ok(screenRows < 11, 'floor should be collapsed on screen: ' + screenRows)
  await page.emulateMedia({ media: 'print' })
  await page.setViewportSize({ width: 794, height: 1123 })
  assert.equal(await page.locator('#root').evaluate((el) => getComputedStyle(el).display), 'none', 'app hidden when printing')
  const printed = await page.locator('.print-sheet tbody tr.ps-row').count()
  assert.equal(printed, 11, 'all 11 rooms print even though a floor is collapsed')
  await page.screenshot({ path: `${out}/building-print.png`, fullPage: true })
  writeFileSync(`${out}/building-print.pdf`, await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true, displayHeaderFooter: false }))
  await page.emulateMedia({ media: 'screen' })
  assert.equal(await page.locator('.print-sheet').evaluate((el) => getComputedStyle(el).display), 'none', 'sheet hidden on screen')

  // ---- filter respected ----
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.getByRole('searchbox', { name: 'Search rooms' }).fill('GA-40')
  await page.emulateMedia({ media: 'print' })
  const filtered = await page.locator('.print-sheet tbody tr.ps-row').count()
  assert.equal(filtered, 6, 'filter limits the printout: ' + filtered)
  assert.match(await page.locator('.ps-meta').innerText(), /Filtered list/)
  await page.emulateMedia({ media: 'screen' })

  // ---- buildings list ----
  await page.goto(`${BASE}/buildings`)
  await page.getByRole('heading', { name: 'Buildings', exact: true }).waitFor()
  await page.emulateMedia({ media: 'print' }); await page.setViewportSize({ width: 794, height: 1123 })
  assert.equal(await page.locator('.print-sheet tbody tr.ps-row').count(), 2)
  await page.screenshot({ path: `${out}/buildings-print.png`, fullPage: true })

  // ---- another page still prints normally (no print sheet there) ----
  await page.emulateMedia({ media: 'screen' })
  await page.goto(`${BASE}/notifications`); await page.waitForTimeout(800)
  await page.emulateMedia({ media: 'print' })
  assert.notEqual(await page.locator('#root').evaluate((el) => getComputedStyle(el).display), 'none', 'other pages are not blanked')
  assert.deepEqual(errors, [])
  console.log('PASS print layout: every floor in full, filters respected, buildings list, other pages untouched')
} finally { await browser.close() }
