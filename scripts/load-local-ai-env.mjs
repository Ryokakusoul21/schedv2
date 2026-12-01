import { readFile } from 'node:fs/promises'

const envPath = new URL('../.env.local', import.meta.url)
const allowedKeys = new Set(['GEMINI_API_KEY', 'AI_MODEL', 'AI_MODEL_NLP', 'AI_MODEL_VISION'])

function parseEnv(text) {
  const parsed = {}
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (!match || !allowedKeys.has(match[1])) continue
    let value = match[2]
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    } else {
      value = value.replace(/\s+#.*$/, '')
    }
    parsed[match[1]] = value
  }
  return parsed
}

export async function loadLocalAiEnv() {
  let text
  try {
    text = await readFile(envPath, 'utf8')
  } catch (error) {
    if (error?.code === 'ENOENT') return
    throw error
  }

  for (const [key, value] of Object.entries(parseEnv(text))) {
    if (!process.env[key]) process.env[key] = value
  }
}
