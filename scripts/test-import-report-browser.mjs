// Stage 8 print check: renders the comparison report in Chrome and prints it to PDF (artifacts/import-report/report.pdf).
// Needs the dev server at http://127.0.0.1:5173 and PLAYWRIGHT_MODULE, like the other browser tests.
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const BASE = process.env.BASE_URL || 'http://127.0.0.1:5173', out = 'artifacts/import-report'
if (!existsSync('scripts/fixtures/schedule-1st-sem-2026.pdf')) { console.log('skip: real schedule fixtures are not present (they are git-ignored)'); process.exit(0) }
mkdirSync(out, { recursive: true })
const rooms = [...readFileSync('supabase/real-rooms.sql', 'utf8').matchAll(/\('(G[A-D]-\d{3}|ANNEX-COMPLAB|ANNEX-AVR)', '([A-Z0-9]+)', '([^']+)'/g)]
  .map(([, code, short, label]) => ({ id: code, code, short_code: short, name: label, capacity: 55 }))

let fail = 0
const ok = (cond, name) => { if (cond) console.log('ok  ', name); else { fail++; console.log('FAIL', name) } }
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' })
const page = await browser.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(BASE + '/sign-in')
const info = await page.evaluate(async (rooms) => (await import('/scripts/import-report-harness.tsx')).mount('/scripts/fixtures/schedule-1st-sem-2026.pdf', rooms), rooms)
await page.emulateMedia({ media: 'print' })
const appHidden = await page.evaluate(() => getComputedStyle(document.getElementById('root')).display === 'none')
const pairs = await page.locator('.ps-pair').count(), imgs = await page.locator('.ps-pair img').count()
await page.pdf({ path: `${out}/report.pdf`, preferCSSPageSize: true, printBackground: true })
await browser.close()

const task = pdfjs.getDocument({ data: new Uint8Array(readFileSync(`${out}/report.pdf`)), verbosity: 0 }), doc = await task.promise
const sizes = []
for (let i = 1; i <= doc.numPages; i++) { const v = (await doc.getPage(i)).view; sizes.push(v[2] > v[3] ? 'L' : 'P') }
const first = (await (await doc.getPage(1)).getTextContent()).items.map((t) => t.str).join(' ')
await task.destroy()
console.log(`     ${info.sections} sections with problems, ${info.rows} table rows, ${doc.numPages} printed pages (${sizes.join('')})`)
ok(appHidden, 'the app is hidden when printing; only the report prints')
ok(pairs === info.sections && imgs === info.sections, 'one side-by-side page per section with problems, each with the original page image')
ok(sizes.filter((s) => s === 'L').length === info.sections && sizes[0] === 'P', 'table pages are portrait, side-by-side pages are landscape')
ok(first.includes('GRANBY COLLEGES OF SCIENCE AND TECHNOLOGY') && first.includes('Schedule Import Comparison'), 'first page carries the institution header and title')
ok(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''))
process.exit(fail ? 1 : 0)
