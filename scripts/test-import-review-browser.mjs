// Stage 9 browser check: the review screen at phone, tablet and desktop widths (harness, no live backend).
// Needs the dev server at http://127.0.0.1:5173 and PLAYWRIGHT_MODULE, like the other browser tests. Screenshots: artifacts/import-review/.
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const BASE = process.env.BASE_URL || 'http://127.0.0.1:5173', out = 'artifacts/import-review'
if (!existsSync('scripts/fixtures/schedule-1st-sem-2026.pdf')) { console.log('skip: real schedule fixtures are not present (they are git-ignored)'); process.exit(0) }
mkdirSync(out, { recursive: true })
const rooms = [...readFileSync('supabase/real-rooms.sql', 'utf8').matchAll(/\('(G[A-D]-\d{3}|ANNEX-COMPLAB|ANNEX-AVR)', '([A-Z0-9]+)', '([^']+)'/g)]
  .map(([, code, short, label]) => ({ id: code, code, short_code: short, name: label, capacity: 55, active: true }))

let fail = 0
const ok = (cond, name) => { if (cond) console.log('ok  ', name); else { fail++; console.log('FAIL', name) } }
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' })
const open = async (width, height = 900, learning = null) => {
  const page = await browser.newPage({ viewport: { width, height } })
  const errors = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(BASE + '/sign-in')
  if (learning) await page.evaluate((l) => { window.__learning = l }, learning)
  await page.evaluate(async (rooms) => (await import('/scripts/import-review-harness.tsx')).mount('/scripts/fixtures/schedule-1st-sem-2026.pdf', rooms), rooms)
  await page.getByText('must fix').first().waitFor()
  await page.locator('img[alt^="Original page"]').waitFor({ state: 'attached' })
  return { page, errors }
}
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
const visible = (page, label) => page.locator(`section[aria-label="${label}"]`).isVisible()

// Phones: tabs, one panel at a time, no sideways scrolling.
for (const w of [320, 390, 430]) {
  const { page, errors } = await open(w)
  ok(!(await overflow(page)), `${w}px: no horizontal scroll`)
  ok(await visible(page, 'Problems') && !(await visible(page, 'In the PDF')) && !(await visible(page, 'Imported')), `${w}px: opens on Problems only`)
  await page.getByRole('tab', { name: 'In the PDF' }).click()
  ok(await visible(page, 'In the PDF') && !(await visible(page, 'Problems')), `${w}px: In the PDF tab shows the original page`)
  await page.screenshot({ path: `${out}/phone-${w}.png`, fullPage: true })
  ok(!errors.length, `${w}px: no page errors ${errors.join(' | ')}`)
  await page.close()
}

// Tablet and desktop: both pages at the same width; three columns on wide screens.
for (const w of [768, 1280, 1920]) {
  const { page, errors } = await open(w)
  const [a, b] = await Promise.all(['In the PDF', 'Imported'].map((l) => page.locator(`section[aria-label="${l}"] > div`).boundingBox()))
  ok(Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1, `${w}px: original and imported pages are the same size (${Math.round(a.width)}x${Math.round(a.height)})`)
  const p = await page.locator('section[aria-label="Problems"]').boundingBox()
  ok(w >= 1280 ? Math.abs(p.y - a.y) < 40 : p.y > a.y + a.height - 5, `${w}px: problems ${w >= 1280 ? 'beside' : 'below'} the pages`)
  ok(!(await overflow(page)), `${w}px: no horizontal scroll`)
  await page.screenshot({ path: `${out}/desktop-${w}.png`, fullPage: false })
  ok(!errors.length, `${w}px: no page errors ${errors.join(' | ')}`)
  await page.close()
}

// Working through problems on desktop.
const { page } = await open(1440)
const count = async (t) => Number((await page.getByText(new RegExp(`[0-9]+ ${t}`)).first().textContent()).match(/\d+/)[0])
const red0 = await count('must fix'), yellow0 = await count('to check')
ok(red0 === 16 && yellow0 === 30, `opens with 16 must fix and 30 to check (${red0}, ${yellow0})`)
await page.getByLabel('Section').selectOption({ label: 'BSIT-3B •' })
await page.locator('section[aria-label="Problems"] li').filter({ hasText: 'System Admin BSIT 3B' }).getByRole('button', { name: 'Yes, ITC8' }).click()
ok(await count('to check') === yellow0 - 1 && await page.locator('section[aria-label="Problems"] li span.bg-primary').filter({ hasText: 'ITC8 Systems Administration and Maintenance' }).count() === 1, 'a suggested subject answers the question (one fewer to check, your reply shown)')
await page.getByRole('button', { name: 'Undo' }).click()
ok(await count('to check') === yellow0, 'Undo reopens it')
await page.getByLabel('Section').selectOption({ label: 'BSIT-2F •' })
const clash = page.locator('section[aria-label="Problems"] li').filter({ hasText: 'it is in GA-309' })
await clash.getByLabel('Move to a room').selectOption('GA-408')
ok(await count('must fix') === red0 - 1, 'moving the clashing class to a free room clears the clash')
await page.locator('section[aria-label="Imported"] [data-cell]').first().click()
ok((await page.evaluate(() => document.querySelector('[data-review] > style')?.textContent ?? '')).includes('stroke:#2148DB'), 'clicking a block on the imported page selects it')
await page.getByRole('button', { name: 'Next problem' }).click()
ok(await page.locator('section[aria-label="Problems"] .ring-primary').count() === 1, 'Next problem jumps to a problem and highlights it')
ok(await page.getByRole('button', { name: /left to answer/ }).isDisabled(), 'Continue is blocked while problems are open')
await page.getByRole('button', { name: 'Comparison PDF' }).click()
await page.waitForFunction(() => window.__prints === 1)
ok(true, 'Comparison PDF opens the print dialog')
ok(await page.locator('section[aria-label="Problems"] li').first().evaluate((li) => li.textContent.includes('?') && li.querySelectorAll('button, select').length >= 2), 'questions read as questions with answers under them')
await page.getByRole('button', { name: 'Overlay' }).click()
ok(await page.locator('section[aria-label="In the PDF"] .opacity-50 svg').count() === 1, 'Overlay lays the imported page over the original')
await page.screenshot({ path: `${out}/working-1440.png` })
await page.close()

// Learning (Stage 12): saved answers from an earlier import are used, listed, and can be undone.
{
  const at = '2026-11-27T06:00:00Z'
  const learning = {
    aliases: [{ id: 'a1', kind: 'instructor', alias: 'Mr. Calvin Doce', alias_norm: 'calvin doce', target: 'Mr. Glen Calvin Doce', created_at: at },
      { id: 'a2', kind: 'subject', alias: 'System Admin BSIT 3B', alias_norm: 'system admin bsit 3b', target: 'Systems Administration and Maintenance', created_at: at }],
    rules: [{ id: 'r1', rule_text: 'GVAL1 meeting 2 hours a week is correct', rule: { kind: 'accept_hours', subject: 'GVAL1', hours: '2 hours' }, active: true, created_at: at }],
  }
  const { page, errors } = await open(1440, 900, learning)
  const n = async (t) => Number((await page.getByText(new RegExp(`[0-9]+ ${t}`)).first().textContent()).match(/\d+/)[0])
  ok(await n('to check') === 30 - 2 - 8, `learning: saved answers lower "to check" from 30 to ${await n('to check')}`)
  ok(await n('answered') === 8, 'learning: rule-answered questions count as answered')
  await page.getByLabel('Section').selectOption({ label: 'BSIT-3B •' })
  await page.getByText('Used 1 saved answer').click()
  ok(await page.getByText('"System Admin BSIT 3B" → Systems Administration and Maintenance · Saved answer from Nov 27').isVisible(), 'learning: the review lists the saved answer it used, with its date')
  await page.getByLabel('Section').selectOption({ label: 'BSIT-1C •' })
  const saved = page.locator('section[aria-label="Problems"] li').filter({ hasText: 'GVAL1' })
  ok(await saved.getByText('Saved answer from Nov 27').count() === 1, 'learning: a rule answer shows as a saved answer')
  await saved.getByRole('button', { name: 'Undo' }).click()
  ok(await n('to check') === 21, 'learning: a saved answer can be undone for this import')
  ok(!errors.length, 'learning: no page errors ' + errors.join(' | '))
  await page.screenshot({ path: `${out}/learning-1440.png` })
  await page.close()
}

// Typed corrections (Stage 11): the AI is simulated; RoomWise previews, and nothing changes until Confirm.
{
  const { page } = await open(1440)
  const sent = []
  const C = (o) => ({ intent: 'unclear', section: null, subject: null, day: null, start: null, room: null, from_text: null, to_text: null, topic: null, reply: '', ...o })
  let down = false
  await page.route('**/functions/v1/import-chat', (route) => {
    const body = route.request().postDataJSON(); sent.push(body)
    if (down) return route.fulfill({ status: 503, json: { code: 'ai_unavailable', error: 'Typing corrections is unavailable right now. The answer buttons still work.' } })
    const t = body.text.toLowerCase()
    const command = t.includes('move') ? C({ intent: 'move_room', section: 'BSIT-1A', subject: 'GE3', day: 'mon', room: 'GA-309' })
      : t.includes('8am') ? C({ intent: 'change_time' })
      : t.includes('calvin') ? C({ intent: 'same_person', from_text: 'Calvin Doce', to_text: 'Glen Calvin Doce' }) : C({ reply: 'Which class do you mean?' })
    return route.fulfill({ json: { command } })
  })
  const typeIt = async (t) => { await page.getByLabel('Type a correction').fill(t); await page.getByRole('button', { name: 'Send' }).click() }
  const math = () => page.locator('section[aria-label="Imported"] [data-cell="p1:mon:1000"]').textContent()
  await typeIt('Move 1A Math on Monday to GA 309')
  await page.getByText('BSIT-1A Mon 10:00–11:30 Mathematics in Modern World: GA-303 → GA-309').waitFor()
  ok((await math()).includes('GA-303'), 'typed: the preview changes nothing before Confirm')
  await page.getByRole('button', { name: 'Confirm' }).click()
  await page.getByText('Done', { exact: true }).waitFor()
  ok((await math()).includes('GA-309'), 'typed: Confirm moves the class (redrawn page shows GA-309)')
  await typeIt('Change BSIT 1A math to 8am')
  await page.getByText('Days and times come from the source schedule').waitFor()
  ok(true, 'typed: a time change is refused with a short reply')
  await page.getByLabel('Section').selectOption({ label: 'BSCS-3A •' })
  const before = Number((await page.getByText(/[0-9]+ to check/).first().textContent()).match(/\d+/)[0])
  await typeIt('Calvin Doce is Glen Calvin Doce')
  await page.getByText('BSCS-3A CSC6: "Mr. Calvin Doce" → Mr. Glen Calvin Doce').waitFor()
  await page.getByRole('button', { name: 'Confirm' }).click()
  ok(Number((await page.getByText(/[0-9]+ to check/).first().textContent()).match(/\d+/)[0]) === before - 1, 'typed: "same person" answers the instructor question')
  const any = page.locator('section[aria-label="Problems"] li').filter({ hasText: 'Is that how it is taught?' }).first()
  await any.getByRole('button', { name: 'Yes, keep it' }).click()
  await page.locator('section[aria-label="Problems"] li').getByRole('button', { name: 'Undo' }).first().click()
  await page.getByLabel('Section').selectOption({ label: 'BSIT-1A •' })
  ok((await math()).includes('GA-309'), 'typed: undoing a button answer keeps the typed room change')
  down = true
  await typeIt('Move 1A Math on Monday to GA 309')
  await page.getByText('Typing corrections is unavailable right now').waitFor()
  ok(await page.getByRole('button', { name: 'Yes, keep it' }).first().isEnabled(), 'typed: when the AI is down the answer buttons still work')
  const leaked = sent.some((b) => /Gatchalian|Ramos|Diaz|Doce/.test(JSON.stringify(b.context)))
  ok(!leaked && sent.every((b) => b.context.sections.length === 25 && b.context.rooms.includes('GA-309')), 'typed: requests carry section, subject and room codes but no instructor names')
  await page.screenshot({ path: `${out}/typing-1440.png` })
  await page.close()
}
await browser.close()
process.exit(fail ? 1 : 0)
