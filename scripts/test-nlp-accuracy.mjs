import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'
import { cases } from './data/nlp-booking-cases.mjs'
import { aiConfig, askStructured, makeClient } from '../supabase/functions/_shared/ai.ts'
import { handleNlp, ModelQuery } from '../supabase/functions/_shared/nlp.ts'
import { loadLocalAiEnv } from './load-local-ai-env.mjs'

const args = process.argv.slice(2)
const splitArg = args.find(arg => arg.startsWith('--split='))
assert.ok(args.every(arg => arg === '--live' || arg.startsWith('--split=')), 'Usage: npm run test:nlp-accuracy [-- --live] [--split=all|tune|holdout]')
const live = args.includes('--live')
assert.equal(args.filter(arg => arg === '--live').length, live ? 1 : 0, 'Duplicate --live flag')
assert.equal(args.filter(arg => arg.startsWith('--split=')).length, splitArg ? 1 : 0, 'Duplicate --split flag')
const split = splitArg?.slice('--split='.length) ?? (live ? 'holdout' : 'all')
assert.ok(['all', 'tune', 'holdout'].includes(split), 'Unknown fixture split')
if (live) await loadLocalAiEnv()
const client = live ? makeClient(process.env.GEMINI_API_KEY) : null
const config = aiConfig('nlp', key => process.env[key], { timeoutMs: 60000 })
const liveDelayMs = 7000
const languages = ['en', 'fil', 'taglish']
const accuracyFields = [
  ['date', 'date'],
  ['start', 'start time'],
  ['end', 'end time'],
  ['capacity', 'capacity'],
  ['equipment', 'equipment'],
  ['building_id', 'building'],
]
const promotionTargets = { criticalField: 0.9, overallExact: 0.85 }
const clarifications = []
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
const group = process.env.NLP_TEST_LANGUAGE
assert.ok(!group || languages.includes(group), 'Unknown benchmark language')
const selectedCases = cases.filter(c => split === 'all' || (c.split ?? 'tune') === split)
assert.ok(selectedCases.length > 0, `No fixtures found for split "${split}"`)
if (live && split === 'holdout') {
  assert.ok(selectedCases.filter(c => c.expected.type === 'query').length >= 10, 'Holdout needs at least 10 query scenarios for the 90% critical-field gate')
}
const samples = selectedCases.flatMap(c => languages.map(language => ({ c, language, message: c[language] }))).filter(s => !group || s.language === group)
assert.ok(samples.every(s => s.message?.trim()), 'Missing fixture phrase')
assert.equal(new Set(samples.map(s => s.message)).size, samples.length, 'Duplicate phrase')
const results = Object.fromEntries(languages.map(lang => [lang, {
  passed: 0,
  evaluated: 0,
  fields: Object.fromEntries(accuracyFields.map(([field]) => [field, { passed: 0, evaluated: 0, failures: [] }])),
}]))
const modelFailures = []
const mismatches = []
let consecutiveModelFailures = 0
let stoppedForModelFailures = false
console.log(`${live ? `Live Gemini benchmark (${config.model})` : 'Simulated model replies'}; split=${split} (${selectedCases.length} scenarios, ${samples.length} utterances)`)

for (const { c, language, message } of samples) {
  const history = c.prior ? [
    { role: 'user', text: c.prior[language] }, { role: 'assistant', text: c.question[language] },
  ] : []
  let failure
  const run = () => handleNlp({ message, history }, {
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
  let response = await run()
  if (live && response.status === 503 && (failure === 'timeout' || failure === 'unavailable')) {
    await delay(65000)
    response = await run()
  }
  let wrong
  if (response.status === 200) wrong = differences(c.expected, response.body)
  else if (failure === 'bad_output' || failure === 'refused') {
    modelFailures.push(`${c.id}/${language}: ${failure}`)
    console.error(`MODEL FAILURE ${c.id}/${language}: ${failure}`)
    consecutiveModelFailures++
    if (live) await delay(liveDelayMs)
    if (consecutiveModelFailures >= 3) {
      stoppedForModelFailures = true
      console.error('Stopping after three consecutive model/API failures to avoid hammering an unavailable model.')
      break
    }
    continue
  }
  else {
    const reason = failure ?? response.body.code ?? response.status
    modelFailures.push(`${c.id}/${language}: ${reason}`)
    console.error(`MODEL/API FAILURE ${c.id}/${language}: ${reason}. This case is unscored; continuing.`)
    consecutiveModelFailures++
    if (live) await delay(liveDelayMs)
    if (consecutiveModelFailures >= 3) {
      stoppedForModelFailures = true
      console.error('Stopping after three consecutive model/API failures to avoid hammering an unavailable model.')
      break
    }
    continue
  }
  consecutiveModelFailures = 0
  const actualType = response.body.type
  if (actualType === 'clarify') {
    clarifications.push({
      id: c.id,
      language,
      message,
      expectedType: c.expected.type,
      question: response.body.question,
    })
  }
  if (c.expected.type === 'query') {
    const actualQuery = response.body.type === 'query' ? response.body.query : {}
    for (const [field] of accuracyFields) {
      const metric = results[language].fields[field]
      let expected = c.expected[field]
      if (field === 'start' || field === 'end') expected = `${c.expected.date}T${expected}:00+08:00`
      let actual = actualQuery[field] ?? (field === 'equipment' ? [] : null)
      let wanted = expected
      if (field === 'equipment') {
        actual = [...actual].sort()
        wanted = [...wanted].sort()
      }
      metric.evaluated++
      if (isDeepStrictEqual(actual, wanted)) metric.passed++
      else metric.failures.push(c.id)
    }
  }
  results[language].evaluated++
  if (wrong.length) {
    mismatches.push(`${c.id}/${language}: ${wrong.join(', ')}`)
    console.error(`ACCURACY MISMATCH ${c.id}/${language}: expected response=${c.expected.type}, actual response=${actualType}; fields=${wrong.join(', ')}`)
  }
  else results[language].passed++
  if (live) await delay(liveDelayMs)
}
for (const [lang, r] of Object.entries(results).filter(([lang]) => !group || lang === group)) {
  const planned = samples.filter(sample => sample.language === lang).length
  console.log(`${lang}: ${r.passed}/${r.evaluated} exact (${planned} planned)`)
}
const passed = Object.values(results).reduce((sum, r) => sum + r.passed, 0)
console.log(`${live ? 'Live benchmark' : 'Simulation'}: ${passed} passed of ${samples.length} planned; ${mismatches.length} accuracy mismatches; ${modelFailures.length} model/API failures.`)
const evaluated = Object.values(results).reduce((sum, r) => sum + r.evaluated, 0)
const unscored = samples.length - evaluated - modelFailures.length
if (unscored > 0) console.log(`${unscored} cases unscored.`)
if (stoppedForModelFailures) console.log('Benchmark stopped early after repeated model/API failures.')
if (clarifications.length) {
  console.log('Clarifying responses (actual response type=clarify):')
  for (const c of clarifications) {
    console.log(`  ${c.id}/${c.language}: expected response=${c.expectedType}; user text="${c.message}"; question="${c.question ?? ''}"`)
  }
}
console.log('Field-level accuracy (expected query cases only):')
for (const [field, label] of accuracyFields) {
  const scores = languages.map(lang => {
    const metric = results[lang].fields[field]
    const percent = metric.evaluated ? `${(100 * metric.passed / metric.evaluated).toFixed(1)}%` : 'n/a'
    const failures = metric.failures.length ? `; failures: ${metric.failures.join(', ')}` : ''
    return `${lang} ${metric.passed}/${metric.evaluated} (${percent})${failures}`
  })
  console.log(`  ${label}: ${scores.join(' | ')}`)
}

let promotionGatePassed = false
if (live) {
  const overallExact = passed / samples.length
  const evaluatedLanguages = languages.filter(lang => !group || lang === group)
  const criticalFieldsPass = evaluatedLanguages.every(lang => ['date', 'start'].every(field => {
    const metric = results[lang].fields[field]
    return metric.evaluated > 0 && metric.passed / metric.evaluated >= promotionTargets.criticalField
  }))
  promotionGatePassed = modelFailures.length === 0 && evaluated === samples.length
    && overallExact >= promotionTargets.overallExact && criticalFieldsPass
  console.log(`Promotion target: date and start time >=${promotionTargets.criticalField * 100}% in each language; overall exact >=${promotionTargets.overallExact * 100}%; all cases scored without model/API failures.`)
  console.log(`NLP promotion gate: ${promotionGatePassed ? 'PASS' : 'FAIL'}`)
}
if (live ? !promotionGatePassed : passed !== samples.length) process.exitCode = 1
