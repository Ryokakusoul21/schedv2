// Every schedule import check in one command: npm run test:import
// Node suites always run. Browser suites run only when PLAYWRIGHT_MODULE is set and the dev server answers at BASE_URL.
import { spawnSync } from 'node:child_process'

const NODE = ['test-pdf-reader', 'test-import-expected', 'test-import-match', 'test-import-check', 'test-import-layout', 'test-import-diff',
  'test-import-report', 'test-import-review', 'test-import-questions', 'test-import-command', 'test-import-learning', 'test-import-same', 'test-db', 'import-accuracy']
const BROWSER = ['test-pdf-reader-browser', 'test-import-report-browser', 'test-import-review-browser', 'test-import-browser']
const base = process.env.BASE_URL || 'http://127.0.0.1:5173'
const serverUp = process.env.PLAYWRIGHT_MODULE ? await fetch(base).then((r) => r.ok).catch(() => false) : false

const results = []
const run = (name) => {
  const t = Date.now()
  const r = spawnSync(process.execPath, [`scripts/${name}.mjs`], { encoding: 'utf8', env: { ...process.env, BASE_URL: base }, timeout: 600_000 })
  const out = (r.stdout ?? '') + (r.stderr ?? '')
  const ok = r.status === 0
  const summary = out.trim().split('\n').filter((l) => /passed|PASS|skip|accuracy/.test(l)).pop() ?? (ok ? 'ok' : 'failed')
  results.push({ name, ok, summary: summary.trim(), s: ((Date.now() - t) / 1000).toFixed(1) })
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name.padEnd(28)} ${results.at(-1).s.padStart(5)}s  ${summary.trim().slice(0, 90)}`)
  if (!ok) console.log(out.split('\n').filter((l) => /FAIL|Error|assert/i.test(l)).slice(0, 8).map((l) => '       ' + l).join('\n'))
}
for (const n of NODE) run(n)
if (serverUp) for (const n of BROWSER) run(n)
else console.log(`skip browser suites (${process.env.PLAYWRIGHT_MODULE ? `no dev server at ${base}` : 'PLAYWRIGHT_MODULE not set'})`)
const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length} of ${results.length} suites passed${failed.length ? ` · failed: ${failed.map((r) => r.name).join(', ')}` : ''}`)
process.exit(failed.length ? 1 : 0)
