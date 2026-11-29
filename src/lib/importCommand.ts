// Stage 11: turns the AI's structured command into a preview of exact changes. Nothing changes until the head confirms.
// The AI never sees instructor names from the system; typed names are matched here, against the names already imported.
import type { ImportCommand } from '../../supabase/functions/_shared/import-chat.ts'
import type { ExtractedPage } from './pdfGrid'
import type { MatchedClass } from './importMatch'
import type { RoomCap } from './importCheck'
import { applyAnswer, issueKey, ROOM_CODES, type Answer, type AnyIssue } from './importReviewState.ts'
import { importNorm } from './importMatch.ts'

export type Rule = { text: string; rule: Record<string, unknown> }
export type Applied = { classes: MatchedClass[]; answers: Answer[]; rule?: Rule }
export type Plan = { ok: true; lines: string[]; apply: () => Applied } | { ok: false; reply: string }
export type Ctx = { pages: ExtractedPage[]; classes: MatchedClass[]; rooms: RoomCap[]; open: AnyIssue[] }

const DAY = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], DAY_NUM: Record<string, number> = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 }
const clock = (t: string) => `${Number(t.slice(0, 2)) % 12 || 12}:${t.slice(3)}`
const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
const secCode = (p: ExtractedPage) => (p.section ?? '').replace(/\s*[–-]\s*/, '-')
const words = (s: string) => importNorm(s).split(' ').filter((w) => w.length > 1)
const MAX_LINES = 8

// "1A" or "bsit 1a" -> the one matching section; two matches is a question, none is a question.
function findPages(ctx: Ctx, section: string | null): ExtractedPage[] | string {
  if (!section) return ctx.pages
  const q = squash(section)
  const exact = ctx.pages.filter((p) => squash(secCode(p)) === q)
  if (exact.length) return exact
  const tail = ctx.pages.filter((p) => squash(secCode(p)).endsWith(q))
  if (tail.length === 1) return tail
  if (tail.length > 1) return `Which section: ${tail.map(secCode).join(' or ')}?`
  return `I could not find section "${section}".`
}

function findRoom(ctx: Ctx, room: string | null) {
  if (!room) return null
  return ctx.rooms.find((r) => squash(r.code) === squash(room)) ?? null
}

const label = (c: MatchedClass, ctx: Ctx) => {
  const sec = c.section || secCode(ctx.pages.find((p) => p.page === c.page)!)
  return `${sec} ${c.days.map((d) => DAY[d]).join('–')} ${clock(c.start)}–${clock(c.end)} ${c.subjectTitle ?? c.subjectText}`
}
const cap = (lines: string[]) => (lines.length > MAX_LINES ? [...lines.slice(0, MAX_LINES), `and ${lines.length - MAX_LINES} more`] : lines)

// The open issues on a class that a room change answers (unknown, missing, TBA, clash, capacity).
const roomIssues = (ctx: Ctx, keys: Set<string>) => ctx.open.filter((i) => keys.has(i.cell_key) && ROOM_CODES.has(i.code) && i.code !== 'over_capacity')

export function planCommand(cmd: ImportCommand, ctx: Ctx): Plan {
  const no = (reply: string): Plan => ({ ok: false, reply })
  if (cmd.intent === 'unclear') return no(cmd.reply || 'Could you say that another way?')
  if (cmd.intent === 'change_time') return no('Days and times come from the source schedule, so they cannot be changed here. Ask whoever made the schedule to fix them, then upload it again.')
  const pages = findPages(ctx, cmd.section)
  if (typeof pages === 'string') return no(pages)
  const onPages = new Set(pages.map((p) => p.page))

  if (cmd.intent === 'move_room') {
    const room = findRoom(ctx, cmd.room)
    if (!room) return no(cmd.room ? `"${cmd.room}" is not in the room list.` : 'Which room should it move to?')
    const subj = cmd.subject ? squash(cmd.subject) : null
    const target = ctx.classes.filter((c) => c.kind === 'class' && onPages.has(c.page)
      && (!subj || squash(c.subjectCode ?? '') === subj || squash(c.subjectTitle ?? '').includes(subj))
      && (!cmd.day || c.days.includes(DAY_NUM[cmd.day])) && (!cmd.start || c.start === cmd.start) && c.roomId !== room.id)
    if (!target.length) return no('No class matches that. Name the section, subject or day.')
    if (!cmd.section && !cmd.subject && target.length > 1) return no('That would move every class. Name a section or subject.')
    const keys = new Set(target.map((c) => c.cellKey))
    return {
      ok: true,
      lines: cap(target.map((c) => `${label(c, ctx)}: ${c.roomId ? ctx.rooms.find((r) => r.id === c.roomId)?.code ?? c.roomText : c.roomText ?? 'no room'} → ${room.code}`)),
      apply: () => ({
        classes: ctx.classes.map((c) => (keys.has(c.cellKey) ? { ...c, roomId: room.id } : c)),
        answers: roomIssues(ctx, keys).map((i) => ({ key: issueKey(i), cell_key: i.cell_key, field: i.field, code: i.code, status: 'resolved' as const, label: room.code, resolution: { room: room.code, typed: true } })),
      }),
    }
  }

  if (cmd.intent === 'same_person') {
    if (!cmd.from_text || !cmd.to_text) return no('Which two names are the same person?')
    const from = words(cmd.from_text), to = words(cmd.to_text)
    // The correct name must be one already in the imported subject tables.
    const known = [...new Set(ctx.classes.map((c) => c.instructorText).filter((x): x is string => !!x))]
    const target = known.filter((n) => { const w = words(n); return to.every((t) => w.includes(t)) }).sort((a, b) => b.length - a.length)[0]
    if (!target) return no(`I could not find "${cmd.to_text}" among the instructors in this file.`)
    const hits = ctx.open.filter((i) => i.field === 'instructor' && onPages.has(i.page) && from.every((t) => words(i.extracted_value).includes(t)) && words(i.extracted_value).length === from.length)
    if (!hits.length) return no(`No open question mentions "${cmd.from_text}".`)
    return {
      ok: true,
      lines: cap(hits.map((i) => `${secCode(ctx.pages.find((p) => p.page === i.page)!)} ${i.cell_key.split(':legend:')[1] ?? ''}: "${i.extracted_value}" → ${target}`)),
      apply: () => {
        let classes = ctx.classes
        const answers = hits.map((i) => { const r = applyAnswer(classes, i, { type: 'suggestion', value: target }, ctx.rooms); classes = r.classes; return r.answer })
        return { classes, answers }
      },
    }
  }

  if (cmd.intent === 'same_subject') {
    if (!cmd.from_text) return no('Which printed text do you mean?')
    const from = importNorm(cmd.from_text)
    const hits = ctx.open.filter((i) => i.field === 'subject' && onPages.has(i.page) && importNorm(i.extracted_value).includes(from))
    if (!hits.length) return no(`No open question mentions "${cmd.from_text}".`)
    const pick = (i: AnyIssue) => {
      const legend = ctx.pages.find((p) => p.page === i.page)!.legend
      const want = squash(cmd.subject ?? cmd.to_text ?? '')
      return legend.find((l) => squash(l.code) === want) ?? legend.find((l) => want && squash(l.title).includes(want)) ?? null
    }
    const plans = hits.map((i) => ({ i, l: pick(i) }))
    const missing = plans.find((x) => !x.l)
    if (missing) return no(`Which subject in ${secCode(ctx.pages.find((p) => p.page === missing.i.page)!)} is "${missing.i.extracted_value}"?`)
    return {
      ok: true,
      lines: cap(plans.map(({ i, l }) => `${secCode(ctx.pages.find((p) => p.page === i.page)!)}: "${i.extracted_value}" → ${l!.code} ${l!.title}`)),
      apply: () => {
        let classes = ctx.classes
        const answers = plans.map(({ i, l }) => { const r = applyAnswer(classes, i, { type: 'suggestion', value: `${l!.code} ${l!.title}` }, ctx.rooms); classes = r.classes; return r.answer })
        return { classes, answers }
      },
    }
  }

  if (cmd.intent === 'room_rule') {
    const room = findRoom(ctx, cmd.room)
    if (!cmd.from_text || !room) return no('Which printed room text, and which room should it always mean?')
    const from = squash(cmd.from_text)
    const target = ctx.classes.filter((c) => c.kind === 'class' && c.roomText && squash(c.roomText) === from && c.roomId !== room.id)
    const keys = new Set(target.map((c) => c.cellKey))
    return {
      ok: true,
      lines: [...cap(target.map((c) => `${label(c, ctx)}: ${c.roomText} → ${room.code}`)), `Future imports: "${cmd.from_text}" always means ${room.code}`],
      apply: () => ({
        classes: ctx.classes.map((c) => (keys.has(c.cellKey) ? { ...c, roomId: room.id } : c)),
        answers: roomIssues(ctx, keys).map((i) => ({ key: issueKey(i), cell_key: i.cell_key, field: i.field, code: i.code, status: 'resolved' as const, label: room.code, resolution: { room: room.code, rule: true },
          alias: { kind: 'room' as const, alias: i.extracted_value, target: room.id } })),
        rule: { text: `"${cmd.from_text}" always means ${room.code}`, rule: { kind: 'room_alias', from: cmd.from_text, to: room.code } },
      }),
    }
  }

  // keep: close matching questions as printed, narrowed by kind, section and subject.
  const KINDS: Record<string, (c: string) => boolean> = {
    hours: (c) => c === 'hours_units_mismatch', room: (c) => c.startsWith('room_') && c !== 'room_conflict', subject: (c) => c.startsWith('subject_') || c === 'legend_not_in_grid',
    instructor: (c) => c.startsWith('instructor_') && c !== 'instructor_conflict', capacity: (c) => c === 'over_capacity',
    clash: (c) => ['room_conflict', 'instructor_conflict', 'section_overlap'].includes(c), all: () => true,
  }
  const kind = KINDS[cmd.topic ?? 'all']
  const subj = cmd.subject ? squash(cmd.subject) : null
  const hits = ctx.open.filter((i) => onPages.has(i.page) && kind(i.code) && (!subj || squash(i.cell_key.split(':legend:')[1] ?? ctx.classes.find((c) => c.cellKey === i.cell_key)?.subjectCode ?? '') === subj))
  if (!hits.length) return no('There is no open question like that.')
  if (!cmd.section && !cmd.subject && (cmd.topic ?? 'all') === 'all') return no('That would keep every question as printed. Name a kind, section or subject.')
  return {
    ok: true,
    lines: cap(hits.map((i) => `${secCode(ctx.pages.find((p) => p.page === i.page)!)}: ${i.message} → keep as printed`)),
    apply: () => ({ classes: ctx.classes, answers: hits.map((i) => applyAnswer(ctx.classes, i, { type: 'keep' }, ctx.rooms).answer) }),
  }
}
