// Checks the hand-checked expected result for the real schedule PDF (Stage 2). Skips when the git-ignored fixture is absent.
import { existsSync, readFileSync } from 'node:fs'

const file = 'scripts/fixtures/schedule-1st-sem-2026.expected.json'
if (!existsSync(file)) { console.log('skip: ' + file + ' is not present (it is git-ignored)'); process.exit(0) }
const E = JSON.parse(readFileSync(file, 'utf8'))
const rooms = new Set([...readFileSync('supabase/real-rooms.sql', 'utf8').matchAll(/'(G[A-D]-\d{3}|ANNEX-COMPLAB|ANNEX-AVR)'/g)].map((m) => m[1]))
const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat']
let pass = 0, fail = 0
const check = (name, fn) => { try { fn(); pass++; console.log('ok  ', name) } catch (e) { fail++; console.log('FAIL', name, '-', e.message) } }

check('25 pages, one section each, no repeats', () => {
  if (E.pages.length !== 25) throw new Error(E.pages.length)
  const s = E.pages.map((p) => p.section)
  if (new Set(s).size !== 25 || s.some((x) => !/^BS(IT|CS)-\d[A-H]$/.test(x))) throw new Error(s.join())
})
check('183 classes in total', () => { const n = E.pages.reduce((a, p) => a + p.classes.length, 0); if (n !== 183 || E.checked.classes !== 183) throw new Error(n) })
check('every class is on the 30-minute grid between 7:00 and 19:00, end after start', () => {
  for (const p of E.pages) for (const c of p.classes) {
    const s = mins(c.start), e = mins(c.end)
    if (s % 30 || e % 30 || s < 420 || e > 1140 || e <= s) throw new Error(`page ${p.page} ${c.start}-${c.end}`)
  }
})
check('every class names a valid day and a subject from its own page legend', () => {
  for (const p of E.pages) {
    const codes = new Set(p.legend.map((x) => x.code))
    for (const c of p.classes) {
      if (!codes.has(c.subject)) throw new Error(`page ${p.page} ${c.subject}`)
      for (const d of c.days ?? [c.day]) if (!DAYS.includes(d)) throw new Error(`page ${p.page} day ${d}`)
    }
  }
})
check('no two classes overlap within a section', () => {
  for (const p of E.pages) {
    const slots = p.classes.flatMap((c) => (c.days ?? [c.day]).map((d) => ({ d, s: mins(c.start), e: mins(c.end) })))
    for (const a of slots) for (const b of slots) if (a !== b && a.d === b.d && a.s < b.e && b.s < a.e) throw new Error(`page ${p.page} ${a.d}`)
  }
})
check('a room is either a real room code or null with its printed text kept', () => {
  for (const p of E.pages) for (const c of p.classes) {
    if (c.room !== null && !rooms.has(c.room)) throw new Error(`page ${p.page} ${c.room}`)
    if (c.room === null && c.kind !== 'practicum' && c.room_text !== 'TBA') throw new Error(`page ${p.page} ${c.room_text}`)
  }
})
check('practicum pages hold one Monday-to-Friday block with no room', () => {
  const ojt = E.pages.filter((p) => p.classes.some((c) => c.kind === 'practicum'))
  if (ojt.map((p) => p.section).join() !== 'BSIT-4A,BSIT-4B,BSIT-4C,BSCS-4A') throw new Error(ojt.map((p) => p.section).join())
  for (const p of ojt) { const c = p.classes.find((x) => x.kind === 'practicum'); if (c.days.join() !== 'mon,tue,wed,thu,fri' || c.room) throw new Error(p.section) }
})
check('known problems in the source PDF are listed (the importer must flag each one)', () => {
  const has = (code, sec) => E.known_issues.some((k) => k.code === code && k.section === sec)
  const must = [['instructor_ambiguous', 'BSIT-2F'], ['instructor_variant', 'BSCS-3A'], ['instructor_incomplete', 'BSIT-1C'],
    ['subject_variant', 'BSIT-1G'], ['subject_variant', 'BSIT-3B'], ['legend_not_in_grid', 'BSCS-4A'], ['room_tba', 'BSIT-4A']]
  const missing = must.filter(([c, s]) => !has(c, s))
  if (missing.length) throw new Error(missing.join(' | '))
  if (E.known_issues.some((k) => /GD 407/.test(k.value ?? ''))) throw new Error('GD 407 is a real room and must not be flagged')
})

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
