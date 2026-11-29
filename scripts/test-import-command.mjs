// Stage 11 check: typed corrections. Request validation, the AI's output shape, and the preview/apply planner on the real PDF
// with simulated AI commands (no live AI). Run: node scripts/test-import-command.mjs
import { existsSync, readFileSync } from 'node:fs'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { ImportCommand, chatSystem, readChatBody } from '../supabase/functions/_shared/import-chat.ts'
import { collectPage, readPage } from '../src/lib/pdfGrid.ts'
import { buildImport } from '../src/lib/importMatch.ts'
import { issueKey, reviewIssues } from '../src/lib/importReviewState.ts'
import { planCommand } from '../src/lib/importCommand.ts'

let pass = 0, fail = 0
const check = async (name, fn) => { try { await fn(); pass++; console.log('ok  ', name) } catch (e) { fail++; console.log('FAIL', name, '-', e.message) } }
const eq = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`\n  got  ${JSON.stringify(a)}\n  want ${JSON.stringify(b)}`) }
const cmd = (o) => ({ intent: 'unclear', section: null, subject: null, day: null, start: null, room: null, from_text: null, to_text: null, topic: null, reply: '', ...o })

await check('requests: text is cleaned and capped; bad bodies are refused; context is size-limited', () => {
  eq(readChatBody(null), null); eq(readChatBody({ text: 42 }), null); eq(readChatBody({ text: '   ' }), null)
  const r = readChatBody({ text: 'Move 1A math\u0000 to GA 309' + 'x'.repeat(400), context: { sections: ['BSIT-1A', 7], subjects: [{ code: 'GE3', title: 'Mathematics' }, { code: 1 }], rooms: Array(500).fill('GA-309') } })
  if (r.text.length > 300 || /\u0000/.test(r.text)) throw new Error('text not cleaned')
  eq(r.context.sections, ['BSIT-1A']); eq(r.context.subjects.length, 1); eq(r.context.rooms.length, 300)
})
await check('the AI must return the exact command shape; the prompt lists codes but no instructor names', () => {
  if (!ImportCommand.safeParse(cmd({ intent: 'move_room', room: 'GA-309' })).success) throw new Error('valid command refused')
  if (ImportCommand.safeParse({ ...cmd({}), intent: 'delete_everything' }).success) throw new Error('unknown intent accepted')
  if (ImportCommand.safeParse({ ...cmd({}), day: 'sunday' }).success) throw new Error('bad day accepted')
  const sys = chatSystem({ sections: ['BSIT-1A'], subjects: [{ code: 'GE3', title: 'Mathematics in Modern World' }], rooms: ['GA-309'] })
  if (!sys.includes('BSIT-1A') || !sys.includes('GE3 Mathematics in Modern World') || !sys.includes('untrusted DATA')) throw new Error('prompt content')
})

const pdf = 'scripts/fixtures/schedule-1st-sem-2026.pdf'
if (!existsSync(pdf)) console.log('skip: real schedule fixtures are not present (they are git-ignored)')
else {
  const rows = [...readFileSync('supabase/real-rooms.sql', 'utf8').matchAll(/\('(G[A-D]-\d{3}|ANNEX-COMPLAB|ANNEX-AVR)', '([A-Z0-9]+)', '([^']+)'/g)]
  const refs = rows.map(([, code, short, label]) => ({ id: code, code, short_code: short, name: label }))
  const rooms = refs.map((r) => ({ id: r.id, code: r.code, capacity: r.code === 'GD-302' ? 60 : 55 }))
  const task = pdfjs.getDocument({ data: new Uint8Array(readFileSync(pdf)), verbosity: 0 }), doc = await task.promise
  const pages = []
  for (let i = 1; i <= doc.numPages; i++) pages.push(readPage(i, await collectPage(await doc.getPage(i), pdfjs.OPS)))
  await task.destroy()
  const m = buildImport(pages, refs)
  const ctx = () => ({ pages, classes: m.classes, rooms, open: reviewIssues(pages, m.classes, m.issues, new Map(), rooms).open })
  const run = (o) => planCommand(cmd(o), ctx())

  await check('"Move BSIT-1A Math on Monday to GA 309": one class, previewed, then moved', () => {
    const p = run({ intent: 'move_room', section: 'BSIT-1A', subject: 'GE3', day: 'mon', room: 'GA 309' })
    eq(p.lines, ['BSIT-1A Mon 10:00–11:30 Mathematics in Modern World: GA-303 → GA-309'])
    const after = p.apply().classes.find((c) => c.page === 1 && c.subjectCode === 'GE3' && c.days[0] === 1)
    eq(after.roomId, 'GA-309')
  })
  await check('"1A" matches BSIT-1A and BSCS-1A, so RoomWise asks which; unknown rooms and sections are refused', () => {
    eq(run({ intent: 'move_room', section: '1A', room: 'GA-309' }), { ok: false, reply: 'Which section: BSIT-1A or BSCS-1A?' })
    eq(run({ intent: 'move_room', section: 'BSIT-1A', room: 'GZ-999' }).reply, '"GZ-999" is not in the room list.')
    eq(run({ intent: 'move_room', section: 'BSIT-9Z', room: 'GA-309' }).reply, 'I could not find section "BSIT-9Z".')
  })
  await check('moving a whole section answers its room questions too (TBA in BSIT-4A)', () => {
    const p = run({ intent: 'move_room', section: 'BSIT-4A', room: 'GA-403' })
    const a = p.apply().answers
    eq(a.map((x) => `${x.code}:${x.label}`), ['room_tba:GA-403'])
  })
  await check('"Calvin Doce is Glen Calvin Doce": matched locally against imported names, answered with a saved alias', () => {
    const p = run({ intent: 'same_person', from_text: 'Calvin Doce', to_text: 'Glen Calvin Doce' })
    eq(p.lines, ['BSCS-3A CSC6: "Mr. Calvin Doce" → Mr. Glen Calvin Doce'])
    const a = p.apply().answers[0]
    eq([a.code, a.alias.kind, a.alias.target], ['instructor_variant', 'instructor', 'Mr. Glen Calvin Doce'])
    eq(run({ intent: 'same_person', from_text: 'Calvin Doce', to_text: 'Juan dela Cruz' }).reply, 'I could not find "Juan dela Cruz" among the instructors in this file.')
  })
  await check('"System Admin means Systems Administration": the subject question is answered', () => {
    const p = run({ intent: 'same_subject', from_text: 'System Admin', subject: 'ITC8' })
    eq(p.lines, ['BSIT-3B: "System Admin BSIT 3B" → ITC8 Systems Administration and Maintenance'])
    eq(p.apply().classes.find((c) => c.subjectText === 'System Admin BSIT 3B').subjectCode, 'ITC8')
  })
  await check('"Keep all the Granby Values hours as printed": the 9 Granby Values hour questions closed, nothing else', () => {
    const p = run({ intent: 'keep', topic: 'hours', subject: 'GVAL1' })
    const a = p.apply().answers
    if (!a.length || a.some((x) => x.code !== 'hours_units_mismatch' || x.status !== 'dismissed')) throw new Error(JSON.stringify(a.map((x) => x.code)))
    eq(a.length, 9)
  })
  await check('a room rule changes matching classes now and is returned to be saved for future imports', () => {
    const p = run({ intent: 'room_rule', from_text: 'Annex Complab', room: 'GA-408' })
    const r = p.apply()
    if (!r.rule || r.rule.rule.to !== 'GA-408' || !p.lines.at(-1).startsWith('Future imports')) throw new Error('no rule')
    if (r.classes.filter((c) => c.roomText === 'Annex Complab').some((c) => c.roomId !== 'GA-408')) throw new Error('not applied')
  })
  await check('time changes, unclear messages and over-broad commands are refused with a short reply', () => {
    if (!/cannot be changed here/.test(run({ intent: 'change_time' }).reply)) throw new Error('time change')
    eq(run({ intent: 'unclear', reply: 'Which class do you mean?' }).reply, 'Which class do you mean?')
    eq(run({ intent: 'keep', topic: 'all' }).reply, 'That would keep every question as printed. Name a kind, section or subject.')
    eq(run({ intent: 'move_room', room: 'GA-309' }).reply, 'That would move every class. Name a section or subject.')
  })
  await check('nothing changes until apply() is called (the preview is side-effect free)', () => {
    const before = JSON.stringify(m.classes)
    run({ intent: 'move_room', section: 'BSIT-1A', room: 'GA-408' }); run({ intent: 'same_person', from_text: 'Calvin Doce', to_text: 'Glen Calvin Doce' })
    eq(JSON.stringify(m.classes), before)
    if (issueKey({ cell_key: 'a', field: 'b', code: 'c' }) !== 'a|b|c') throw new Error('key')
  })
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
