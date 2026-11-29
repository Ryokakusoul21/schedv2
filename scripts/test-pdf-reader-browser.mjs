// Stage 3 browser check: src/lib/pdfRead.ts reads the real schedule PDF inside Chrome with the pdf.js worker.
// Needs the dev server at http://127.0.0.1:5173 and PLAYWRIGHT_MODULE, like the other browser tests.
import { existsSync, readFileSync } from 'node:fs'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const BASE = process.env.BASE_URL || 'http://127.0.0.1:5173'
const exp = 'scripts/fixtures/schedule-1st-sem-2026.expected.json'
if (!existsSync(exp)) { console.log('skip: real schedule fixtures are not present (they are git-ignored)'); process.exit(0) }
const E = JSON.parse(readFileSync(exp, 'utf8'))

const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' })
const page = await browser.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(BASE + '/sign-in')
const got = await page.evaluate(async () => {
  const { readSchedulePdf, looksScanned } = await import('/src/lib/pdfRead.ts')
  const blob = await (await fetch('/scripts/fixtures/schedule-1st-sem-2026.pdf')).blob()
  const t = performance.now()
  const pages = await readSchedulePdf(blob)
  return { ms: Math.round(performance.now() - t), scanned: looksScanned(pages), pages: pages.map((p) => ({ section: p.section, classes: p.classes.map((c) => [c.days.join(), c.start, c.end, c.subjectText, c.roomText]), warnings: p.warnings })) }
})
await browser.close()

let fail = 0
const want = E.pages.flatMap((p) => p.classes.map((c) => [(c.days ?? [c.day]).join(), c.start, c.end, c.kind === 'practicum' ? c.text : c.subject_text, c.room_text].join('|')))
const have = got.pages.flatMap((p) => p.classes.map((c) => c.join('|')))
const missing = want.filter((x) => !have.includes(x)), extra = have.filter((x) => !want.includes(x))
console.log(`read ${got.pages.length} pages, ${have.length} classes in ${got.ms} ms`)
if (got.pages.length !== 25 || missing.length || extra.length || got.scanned) { fail++; console.log('FAIL browser result differs', missing.slice(0, 5), extra.slice(0, 5)) } else console.log('ok   browser result matches the expected result exactly')
if (errors.length) { fail++; console.log('FAIL page errors', errors) } else console.log('ok   no page errors')
process.exit(fail ? 1 : 0)
