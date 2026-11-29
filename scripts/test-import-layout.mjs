// Stage 6 check: imported classes drawn back onto the original grid (src/lib/importLayout.ts). Run: node scripts/test-import-layout.mjs
// With PLAYWRIGHT_MODULE set, also saves side-by-side images (original page | redrawn page) to artifacts/import-layout/.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { collectPage, readPage } from '../src/lib/pdfGrid.ts'
import { buildImport } from '../src/lib/importMatch.ts'
import { layoutSheet, sheetSvg, yAt } from '../src/lib/importLayout.ts'

let pass = 0, fail = 0
const check = async (name, fn) => { try { await fn(); pass++; console.log('ok  ', name) } catch (e) { fail++; console.log('FAIL', name, '-', e.message) } }
const near = (a, b) => Math.abs(a - b) < 0.5

await check('time positions: exact on row borders, proportional inside a row, clamped outside', () => {
  const g = { rows: [{ y: 100, min: 420 }, { y: 115, min: 450 }, { y: 160, min: 480 }] }
  if (yAt(g, 420) !== 100 || yAt(g, 450) !== 115 || yAt(g, 465) !== 137.5 || yAt(g, 300) !== 100 || yAt(g, 999) !== 160) throw new Error('wrong positions')
})

const pdf = 'scripts/fixtures/schedule-1st-sem-2026.pdf'
if (!existsSync(pdf)) console.log('skip: real schedule fixtures are not present (they are git-ignored)')
else {
  const rows = [...readFileSync('supabase/real-rooms.sql', 'utf8').matchAll(/\('(G[A-D]-\d{3}|ANNEX-COMPLAB|ANNEX-AVR)', '([A-Z0-9]+)', '([^']+)'/g)]
  const rooms = rows.map(([, code, short, label]) => ({ id: code, code, short_code: short, name: label }))
  const data = new Uint8Array(readFileSync(pdf))
  const task = pdfjs.getDocument({ data: data.slice(), verbosity: 0 }), doc = await task.promise
  const pages = []
  for (let i = 1; i <= doc.numPages; i++) pages.push(readPage(i, await collectPage(await doc.getPage(i), pdfjs.OPS)))
  await task.destroy()
  const m = buildImport(pages, rooms)
  const code = (id) => id
  const sheets = pages.map((p) => layoutSheet(p, m.classes, code))

  await check('every page has a grid to draw on', () => { const bad = sheets.filter((s) => !s).length; if (bad) throw new Error(bad + ' pages') })
  await check('a correct import lands exactly on the printed blocks (all 183 classes, all 25 pages)', () => {
    const bad = []
    for (const p of pages) for (const c of p.classes) {
      const b = sheets[p.page - 1].blocks.find((x) => x.cellKey === c.cellKey)
      if (!b || !near(b.x0, c.box.x0) || !near(b.x1, c.box.x1) || !near(b.y0, c.box.y0) || !near(b.y1, c.box.y1)) bad.push(c.cellKey)
    }
    if (bad.length) throw new Error(bad.slice(0, 8).join(', '))
  })
  await check('a wrong end time or day moves the block away from the printed one', () => {
    const c = m.classes.find((x) => x.page === 1 && x.days[0] === 1 && x.start === '10:00')
    const moved = layoutSheet(pages[0], m.classes.map((x) => (x === c ? { ...x, end: '12:00', days: [2] } : x)), code).blocks.find((b) => b.cellKey === c.cellKey)
    const orig = pages[0].classes.find((x) => x.cellKey === c.cellKey).box
    if (near(moved.y1, orig.y1) || near(moved.x0, orig.x0)) throw new Error('block did not move')
  })
  await check('the drawing shows the imported subject and room code, and escapes text', () => {
    const svg = sheetSvg(sheets[0], new Map([[m.classes[0].cellKey, 'red']]))
    if (!svg.includes('(Room GA-309)') || !svg.includes('Purposive Communication') || !svg.includes('#DC4C4C')) throw new Error('missing content')
    const evil = sheetSvg({ ...sheets[0], header: ['<script>x</script>'] })
    if (evil.includes('<script>')) throw new Error('not escaped')
  })

  if (process.env.PLAYWRIGHT_MODULE) {
    const { chromium } = await import(process.env.PLAYWRIGHT_MODULE)
    const out = 'artifacts/import-layout'
    mkdirSync(out, { recursive: true })
    const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' })
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } })
    // Render the original page with pdf.js in the browser and place the redrawn SVG next to it at the same scale.
    const lib = readFileSync('node_modules/pdfjs-dist/legacy/build/pdf.min.mjs', 'utf8'), worker = readFileSync('node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs', 'utf8')
    for (const n of [1, 11]) {
      await page.setContent(`<body style="margin:0;display:flex;gap:8px;background:#ccc"><canvas id="c"></canvas><div id="s">${sheetSvg(sheets[n - 1])}</div></body>`)
      await page.evaluate(async ({ lib, worker, b64, n }) => {
        const mod = await import(URL.createObjectURL(new Blob([lib], { type: 'text/javascript' })))
        mod.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([worker], { type: 'text/javascript' }))
        const doc = await mod.getDocument({ data: Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0)) }).promise
        const pg = await doc.getPage(n), vp = pg.getViewport({ scale: 1 }), cv = document.getElementById('c')
        cv.width = vp.width; cv.height = vp.height
        await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise
      }, { lib, worker, b64: Buffer.from(data).toString('base64'), n })
      await page.screenshot({ path: `${out}/page-${String(n).padStart(2, '0')}.png`, fullPage: true })
    }
    await browser.close()
    console.log('     saved side-by-side images to ' + out)
  }
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
