// Sends only the two checked-in synthetic schedules to the configured Gemini model.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { aiConfig, AiUnavailable, askStructured, makeClient } from '../supabase/functions/_shared/ai.ts'
import { ParsedSchedule, rowsFromParsed, SCHEDULE_SYSTEM, sniffScheduleFile } from '../supabase/functions/_shared/schedule-ai.ts'
import { loadLocalAiEnv } from './load-local-ai-env.mjs'
await loadLocalAiEnv()
const client = makeClient(process.env.GEMINI_API_KEY)
const cfg = aiConfig('vision', key => process.env[key], { maxTokens: 16000, timeoutMs: 110000 })
const rooms = ['T-101','T-202'].map(code => ({ id: code, code, name: code, short_code: code.replace('-', '') }))
for (const file of ['synthetic-schedule-list.pdf','synthetic-schedule-cards.png']) {
  const bytes = readFileSync(new URL('./data/' + file, import.meta.url))
  const kind = sniffScheduleFile(bytes)
  if (!kind) throw new Error(`Unsupported synthetic fixture: ${file}`)
  let parsed
  try {
    parsed = await askStructured(client, cfg, { system: SCHEDULE_SYSTEM, schema: ParsedSchedule,
      content: [{ type: kind.kind === 'pdf' ? 'document' : 'image', source: { type: 'base64', media_type: kind.media_type, data: bytes.toString('base64') } },
        { type: 'text', text: 'Return every class meeting in this schedule.' }] })
  } catch (error) {
    if (!(error instanceof AiUnavailable)) throw error
    console.error('MODEL FAILURE', file, error.reason)
    process.exitCode = 1
    continue
  }
  try {
    assert.ok(parsed.is_schedule)
    const { rows } = rowsFromParsed(parsed, rooms)
    assert.deepEqual(rows.map(r => [r.subject,r.day,r.start,r.end,r.room_id,r.section]).sort(), [
      ['ALPHA101',1,'08:00','09:00','T-101','TEST-A'], ['BETA202',4,'14:30','16:00','T-202','TEST-A'] ])
    console.log('PASS', file, cfg.model)
  } catch (error) {
    if (!(error instanceof assert.AssertionError)) throw error
    console.error('ACCURACY MISMATCH', file, cfg.model)
    process.exitCode = 1
  }
  await delay(13000)
}
