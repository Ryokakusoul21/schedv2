// Isolated browser checks for the AI Scheduling floating panel. Mocks auth and API; no live writes.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' })
const base = process.env.BASE_URL || 'http://localhost:5173'
const out = 'artifacts/ai-scheduling'
await mkdir(out, { recursive: true })

const at = (d, hm) => `${d}T${hm}:00+08:00`
const found = (id, name, instant) => ({ room_id: id, name, building_id: 'b', building: 'Building A', capacity: 40, floor: 3, equipment: ['projector'], room_type: 'classroom', instant, score: 1, reasons: [] })
const errors = []
const page = await browser.newPage()
page.setDefaultTimeout(10000)
page.on('pageerror', (e) => errors.push(e.message))
await page.clock.setFixedTime(new Date('2026-11-24T02:00:00Z'))
await page.route(/\/src\/lib\/auth\.tsx(\?.*)?$/, (r) => r.fulfill({ contentType: 'application/javascript',
  body: "export const AuthProvider=({children})=>children;export const useAuth=()=>({profile:{id:'fixture',full_name:'Fixture Faculty',active:true,roles:['faculty']},loading:false,signedIn:true,has:r=>r==='faculty'});" }))
await page.route('**/auth/v1/**', (r) => r.fulfill({ json: {} }))
await page.route('**/functions/v1/nlp-booking', (r) => r.fulfill({ json: { type: 'query', summary: '30 people, Wednesday 2:00 to 4:00 PM', notes: [],
  query: { start: at('2026-11-25', '14:00'), end: at('2026-11-25', '16:00'), capacity: 30, equipment: [], accessible: false, building_id: null, room_type: null, purpose: null, repeat: 'none', until: null } } }))
await page.route('**/rest/v1/**', (r) => {
  const name = new URL(r.request().url()).pathname.split('/').pop()
  if (name === 'bookings') return r.fulfill({ json: [{ id: 'b1', room_id: 'r1', title: 'Lecture', status: 'confirmed', kind: 'adhoc', series_id: null, checked_in_at: null, time_range: '["2026-11-20 01:00:00+00","2026-11-20 03:00:00+00")', needs_approval: false, rooms: { name: 'GA-303' } }] })
  if (name === 'find_rooms') return r.fulfill({ json: { results: [found('r2', 'GA-304', false), found('r1', 'GA-303', true)], relaxed_building: false, alternative_times: [] } })
  if (name === 'faculty_dashboard') return r.fulfill({ json: {} })
  return r.fulfill({ json: name === 'unread_notifications' ? 0 : [] })
})

const launcher = page.locator('.copilot-launcher')
const panel = page.getByRole('dialog', { name: 'AI Scheduling' })
const noOverflow = async (w) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `page overflows sideways at ${w}px`)

try {
  for (const w of [320, 390, 430, 1440]) {
    await page.setViewportSize({ width: w, height: 860 })
    await page.goto(base + '/')
    await launcher.click()
    await panel.waitFor()
    assert.equal(await panel.locator('textarea').evaluate((t) => t === document.activeElement), true, 'input focused on open')
    await noOverflow(w)
    await page.screenshot({ path: `${out}/open-${w}.png`, animations: 'disabled' })
    await page.keyboard.press('Escape')
    await panel.waitFor({ state: 'detached' })
  }

  // Ctrl+K toggles; open state survives reload.
  await page.keyboard.press('Control+k'); await panel.waitFor()
  await page.reload(); await panel.waitFor()

  // Book-again chip uses the person's own latest booking.
  await panel.getByRole('button', { name: 'Book GA-303 again' }).waitFor()

  // Ask, see room cards, Review hands off to the Book page with room and time.
  await panel.locator('textarea').fill('30 people tomorrow 2 to 4 PM')
  await panel.locator('textarea').press('Enter')
  await panel.locator('.ai-room').first().waitFor()
  assert.equal(await panel.locator('.ai-room').count(), 2)
  assert.match(await panel.locator('.ai-room').first().innerText(), /GA-304.*Needs approval/s)
  await page.screenshot({ path: `${out}/results-1440.png`, animations: 'disabled' })
  await panel.locator('.ai-room').nth(1).getByRole('button', { name: 'Review' }).click()
  await page.waitForURL(/\/book\?/)
  const u = new URL(page.url())
  assert.equal(u.searchParams.get('room'), 'r1')
  assert.equal(u.searchParams.get('start'), at('2026-11-25', '14:00'))
  assert.equal(await panel.count(), 0, 'panel closed after Review')
  await launcher.waitFor({ state: 'detached' })

  // Still available on My Bookings.
  await page.goto(base + '/bookings'); await launcher.waitFor()

  assert.deepEqual(errors, [])
  console.log('AI Scheduling browser checks passed')
} finally {
  await browser.close()
}
