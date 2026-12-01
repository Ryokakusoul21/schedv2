import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { cases } from './data/nlp-blind-time-eval-v1.mjs'
import { loadLocalAiEnv } from './load-local-ai-env.mjs'
import { aiConfig, askStructured, makeClient } from '../supabase/functions/_shared/ai.ts'
import { handleNlp, ModelQuery } from '../supabase/functions/_shared/nlp.ts'

await loadLocalAiEnv()
const model = process.env.NLP_BLIND_MODEL
const apiKey = process.env.GEMINI_API_KEY
assert.ok(apiKey, 'GEMINI_API_KEY is missing from the environment and .env.local')
assert.ok(model && !/-latest$/i.test(model), 'Set NLP_BLIND_MODEL to a stable Gemini model ID')
assert.ok(cases.length >= 100, 'Blind evaluation needs at least 100 cases')

const client = makeClient(apiKey)
const config = aiConfig('nlp', key => key === 'AI_MODEL_NLP' ? model : process.env[key], { timeoutMs: 20_000 })
const now = Date.parse('2030-01-07T08:00:00+08:00')
const context = { buildings: [], equipment: [] }
const languages = ['en', 'fil', 'taglish']
const scores = Object.fromEntries(languages.map(language => [language, {
  cases: 0, exact: 0,
  date: { correct: 0, total: 0 },
  start: { correct: 0, total: 0 },
  capacity: { correct: 0, total: 0 },
  mismatches: [],
}]))
const failures = []
let consecutiveFailures = 0
let stopRequested = false
process.on('SIGINT', () => {
  stopRequested = true
  console.error('Stop requested; finishing the current request before summarizing scored cases.')
})

console.log(`Blind time interpretation check: ${model}; ${cases.length} cases; paced 7 seconds between requests.`)
console.log('This focused check is not the complete multilingual NLP promotion benchmark.')

for (let i = 0; i < cases.length; i++) {
  const c = cases[i]
  const lang = c.language
  let failure
  let response
  try {
    response = await handleNlp({ message: c.message, history: [] }, {
      nowMs: () => now,
      context: async () => context,
      rateOk: async () => true,
      extract: async (system, content) => {
        try { return await askStructured(client, config, { system, content, schema: ModelQuery }) }
        catch (error) { failure = error.reason; throw error }
      },
    })
  } catch (error) {
    failure ??= error?.name ?? 'unexpected_error'
  }

  const score = scores[lang]
  if (response?.status !== 200) {
    failures.push(`${c.id}: ${failure ?? response?.body?.code ?? `status_${response?.status ?? 'none'}`}`)
    consecutiveFailures++
  } else {
    score.cases++
    score.date.total++
    score.start.total++
    score.capacity.total++
    const query = response.body.type === 'query' ? response.body.query : null
    const dateOk = query?.date === c.expected.date
    const startOk = query?.start === `${c.expected.date}T${c.expected.start}:00+08:00`
    const capacityOk = query?.capacity === c.expected.capacity
    if (dateOk) score.date.correct++
    if (startOk) score.start.correct++
    if (capacityOk) score.capacity.correct++
    if (dateOk && startOk && capacityOk) score.exact++
    else score.mismatches.push(`${c.id}: ${[
      response.body.type !== 'query' && `response expected=query actual=${response.body.type}`,
      !dateOk && `date expected=${c.expected.date} actual=${query?.date ?? 'missing'}`,
      !startOk && `start expected=${c.expected.start} actual=${query?.start ?? 'missing'}`,
      !capacityOk && `capacity expected=${c.expected.capacity} actual=${query?.capacity ?? 'missing'}`,
    ].filter(Boolean).join('; ')}`)
    consecutiveFailures = 0
  }

  if ((i + 1) % 15 === 0 || i + 1 === cases.length) {
    console.log(`Progress: ${i + 1}/${cases.length}; terminal API failures: ${failures.length}`)
  }
  if (consecutiveFailures >= 3) {
    console.error('Stopping after three consecutive model/API failures.')
    break
  }
  if (stopRequested) break
  if (i + 1 < cases.length) await delay(7000)
}

for (const language of languages) {
  const s = scores[language]
  const pct = (n, d) => d ? `${(100 * n / d).toFixed(1)}%` : 'n/a'
  console.log(`${language}: exact ${s.exact}/${s.cases}; date ${s.date.correct}/${s.date.total} (${pct(s.date.correct, s.date.total)}); start ${s.start.correct}/${s.start.total} (${pct(s.start.correct, s.start.total)}); capacity ${s.capacity.correct}/${s.capacity.total} (${pct(s.capacity.correct, s.capacity.total)})`)
  for (const mismatch of s.mismatches) console.log(`  MISMATCH ${mismatch}`)
}
console.log(`Terminal model/API failures: ${failures.length}`)
for (const failure of failures) console.log(`  API FAILURE ${failure}`)
const evaluated = Object.values(scores).reduce((sum, score) => sum + score.cases, 0)
const mismatches = Object.values(scores).reduce((sum, score) => sum + score.mismatches.length, 0)
console.log(`Scored ${evaluated}/${cases.length}; accuracy mismatches: ${mismatches}.`)
if (evaluated !== cases.length || failures.length || mismatches) process.exitCode = 1

