import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'
import { cases } from './data/nlp-booking-cases.mjs'
import { aiConfig, askStructured, makeClient } from '../supabase/functions/_shared/ai.ts'
import { handleNlp, ModelQuery } from '../supabase/functions/_shared/nlp.ts'

const args = process.argv.slice(2)
assert.ok(args.length === 0 || (args.length === 1 && args[0] === '--live'), 'Usage: npm run test:nlp-accuracy [-- --live]')
const live = args[0] === '--live'
const client = live ? makeClient(process.env.GEMINI_API_KEY) : null
const config = aiConfig('nlp', key => process.env[key])
const languages = ['en', 'fil', 'taglish']
const now = Date.parse('2030-01-07T08:00:00+08:00')
const inventory = {
  buildings: [{ id: 'main', name: 'Main Building' }, { id: 'annex', name: 'Annex' }],
  equipment: ['air conditioning', 'microphone', 'projector', 'whiteboard'],
}
const emptyExtraction = {
  intent: 'find_room', date_kind: 'unspecified', month: null, day: null, year: null,
  weekday: null, week_modifier: null, start_time: null, end_time: null, duration_minutes: null,
  capacity: null, equipment: [], room_type: null, building: null, accessible: false, purpose: null,
  repeat: 'none', repeat_end_kind: 'none', repeat_count: null, repeat_until_month: null,
  repeat_until_day: null, repeat_until_year: null, clarifying_question: null,
}

function differences(expected, body) {
  if (body.type !== expected.type) return ['type']
  if (body.type !== 'query') return []
  const wrong = []
  for (const [field, value] of Object.entries(expected)) {
    if (field === 'type') continue
    let actual = body.query[field], wanted = value
    if (field === 'start' || field === 'end') wanted = `${expected.date}T${value}:00+08:00`
    if (field === 'equipment') {
      actual = [...actual].sort()
      wanted = [...value].sort()
    }
    if (!isDeepStrictEqual(actual, wanted)) wrong.push(field)
  }
  return wrong
}

assert.equal(new Set(cases.map(c => c.id)).size, cases.length, 'Duplicate scenario ID')
const samples = cases.flatMap(c => languages.map(language => ({ c, language, message: c[language] })))
assert.ok(samples.every(s => s.message?.trim()), 'Missing fixture phrase')
assert.equal(new Set(samples.map(s => s.message)).size, samples.length, 'Duplicate phrase')
const results = Object.fromEntries(languages.map(lang => [lang, { passed: 0, evaluated: 0 }]))
console.log(live ? `Live Gemini benchmark (${config.model})` : 'Simulated model replies: testing fixture and booking logic')

let interrupted = false
for (const { c, language, message } of samples) {
  const history = c.prior ? [
    { role: 'user', text: c.prior[language] }, { role: 'assistant', text: c.question[language] },
  ] : []
  let failure
  const response = await handleNlp({ message, history }, {
    nowMs: () => now, context: async () => inventory, rateOk: async () => true,
    extract: async (system, content) => {
      if (!live) return ModelQuery.parse({ ...emptyExtraction, language, ...c.model })
      try {
        return await askStructured(client, config, { system, content, schema: ModelQuery })
      } catch (error) {
        failure = error.reason
        throw error
      }
    },
  })
  let wrong
  if (response.status === 200) wrong = differences(c.expected, response.body)
  else if (failure === 'bad_output' || failure === 'refused') wrong = [failure]
  else {
    console.error(`Interrupted at ${c.id}/${language}: ${response.body.code ?? response.status}. Remaining cases are unscored.`)
    interrupted = true
    break
  }
  results[language].evaluated++
  if (wrong.length) console.error(`FAIL ${c.id}/${language}: ${wrong.join(', ')}`)
  else results[language].passed++
}
for (const [lang, r] of Object.entries(results)) console.log(`${lang}: ${r.passed}/${r.evaluated} exact (${cases.length} planned)`)
const passed = Object.values(results).reduce((sum, r) => sum + r.passed, 0)
console.log(`${live ? 'Live benchmark' : 'Simulation'}: ${passed} passed of ${samples.length} planned.`)
if (interrupted || passed !== samples.length) process.exitCode = 1
