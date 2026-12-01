import { pathToFileURL } from 'node:url'
import { loadLocalAiEnv } from './load-local-ai-env.mjs'

export async function checkGeminiModel(model, kinds, apiKey, fetchImpl = fetch, logger = console) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 20_000)
  try {
    const response = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: 'Reply with OK.' }] }],
          generationConfig: { maxOutputTokens: 64 },
        }),
        signal: controller.signal,
      },
    )
    if (!response.ok) {
      const detail = response.status === 404 ? ' (model not found or unavailable)' : ''
      logger.error(`Model check failed for ${kinds.join('/')} (${model}): HTTP ${response.status}${detail}.`)
      return false
    }

    const result = await response.json()
    const text = result.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('').trim()
    if (!text) {
      logger.error(`Model check failed for ${kinds.join('/')} (${model}): response contained no generated text.`)
      return false
    }
    logger.log(`Model check passed for ${kinds.join('/')} (${model}).`)
    return true
  } catch (error) {
    const detail = error?.name === 'AbortError' ? 'timed out' : 'request failed'
    logger.error(`Model check failed for ${kinds.join('/')} (${model}): ${detail}.`)
    return false
  } finally {
    clearTimeout(timeout)
  }
}

async function main() {
  if (process.argv.includes('--help')) {
    console.log('Checks each distinct AI_MODEL_NLP / AI_MODEL_VISION model with one minimal Gemini request.')
    console.log('Reads GEMINI_API_KEY and model overrides from the environment, then .env.local.')
    return
  }

  await loadLocalAiEnv()
  const env = (key) => process.env[key]
  const apiKey = env('GEMINI_API_KEY')
  if (!apiKey) {
    console.error('Model check blocked: GEMINI_API_KEY is missing from the environment and .env.local.')
    process.exitCode = 1
    return
  }

  const models = [
    ['NLP', env('AI_MODEL_NLP') || env('AI_MODEL')],
    ['vision', env('AI_MODEL_VISION') || env('AI_MODEL')],
  ]
  const missing = models.filter(([, model]) => !model)
  if (missing.length) {
    console.error(`Model check blocked: set AI_MODEL or both feature overrides; no verified fallback is assumed (${missing.map(([kind]) => kind).join(', ')}).`)
    process.exitCode = 1
    return
  }

  const grouped = new Map()
  for (const [kind, model] of models) {
    if (/-latest$/i.test(model)) {
      console.error(`Model check blocked: ${kind} uses the moving alias "${model}". Set a stable named model instead.`)
      process.exitCode = 1
      continue
    }
    grouped.set(model, [...(grouped.get(model) ?? []), kind])
  }

  for (const [model, kinds] of grouped) {
    if (!await checkGeminiModel(model, kinds, apiKey)) process.exitCode = 1
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
