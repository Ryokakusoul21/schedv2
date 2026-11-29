// Thin, testable wrapper around the Google Gemini API. Server-side only: the API key never reaches the browser.
// Callers still build Anthropic-style content blocks (text / image / document); this file translates them to Gemini.
//
// Design rules (see docs/ai-safety notes in each feature):
//  * The model is given NO tools. It can only return JSON that matches a schema; our code validates it and performs
//    every database action itself, as the signed-in user, through role-checked functions.
//  * Structured output uses Gemini's responseMimeType + responseJsonSchema.
import { z } from 'zod'

export type AiFailure = 'not_configured' | 'timeout' | 'unavailable' | 'refused' | 'bad_output'

export class AiUnavailable extends Error {
  reason: AiFailure
  constructor(reason: AiFailure, message?: string) {
    super(message ?? reason)
    this.name = 'AiUnavailable'
    this.reason = reason
  }
}

/** The one SDK method we use, described structurally so tests can supply a fake. */
export interface AiClient {
  beta: {
    messages: {
      create(
        params: Record<string, unknown>,
        options?: { timeout?: number; maxRetries?: number },
      ): Promise<{ stop_reason?: string | null; content: { type: string; text?: string }[] }>
    }
  }
}

class HttpError extends Error {
  status: number
  constructor(status: number) {
    super(`HTTP ${status}`)
    this.name = 'HttpError'
    this.status = status
  }
}

type Block = { type: string; text?: string; source?: { media_type?: string; data?: string } }
const toPart = (b: Block) =>
  b.type === 'text' ? { text: b.text ?? '' } : { inlineData: { mimeType: b.source?.media_type, data: b.source?.data } }

/** Gemini REST client exposed through the same small interface the features already use. */
export function makeClient(apiKey: string | undefined): AiClient {
  if (!apiKey) throw new AiUnavailable('not_configured', 'GEMINI_API_KEY is not set')
  const create = async (params: Record<string, unknown>, options?: { timeout?: number; maxRetries?: number }) => {
    const msgs = params.messages as { content: string | Block[] }[]
    const content = msgs[0].content
    const parts = typeof content === 'string' ? [{ text: content }] : content.map(toPart)
    const body = {
      systemInstruction: { parts: [{ text: String(params.system ?? '') }] },
      contents: [{ role: 'user', parts }],
      generationConfig: {
        maxOutputTokens: params.max_tokens,
        responseMimeType: 'application/json',
        responseJsonSchema: params.json_schema,
      },
    }
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(String(params.model))}:generateContent`
    const tries = 1 + (options?.maxRetries ?? 1)
    for (let i = 0; ; i++) {
      const ctrl = new AbortController()
      const timer = setTimeout(() => ctrl.abort(), options?.timeout ?? 60_000)
      try {
        const r = await fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify(body),
          signal: ctrl.signal,
        })
        if (!r.ok) {
          if ((r.status === 429 || r.status >= 500) && i + 1 < tries) continue
          throw new HttpError(r.status)
        }
        const j = await r.json()
        const cand = j.candidates?.[0]
        const finish: string | undefined = cand?.finishReason
        const stop_reason = j.promptFeedback?.blockReason || finish === 'SAFETY' || finish === 'PROHIBITED_CONTENT'
          ? 'refusal'
          : finish === 'MAX_TOKENS' ? 'max_tokens' : 'end_turn'
        const text = (cand?.content?.parts ?? []).filter((p: { thought?: boolean }) => !p.thought).map((p: { text?: string }) => p.text ?? '').join('')
        return { stop_reason, content: [{ type: 'text', text }] }
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') {
          const t = new Error('timeout')
          t.name = 'APIConnectionTimeoutError'
          throw t
        }
        throw e
      } finally {
        clearTimeout(timer)
      }
    }
  }
  return { beta: { messages: { create } } }
}

export type AiKind = 'nlp' | 'vision'
export interface AiConfig {
  model: string
  effort: 'low' | 'medium' | 'high'
  maxTokens: number
  timeoutMs: number
}

const DEFAULT_MODEL = 'gemini-2.5-flash'

/** Model per feature; override with AI_MODEL / AI_MODEL_NLP / AI_MODEL_VISION (e.g. to trade accuracy for cost). */
export function aiConfig(kind: AiKind, env: (k: string) => string | undefined, over: Partial<AiConfig> = {}): AiConfig {
  const model = (kind === 'nlp' ? env('AI_MODEL_NLP') : env('AI_MODEL_VISION')) || env('AI_MODEL') || DEFAULT_MODEL
  return {
    model,
    effort: kind === 'nlp' ? 'low' : 'medium',
    maxTokens: kind === 'nlp' ? 2000 : 8000,
    timeoutMs: kind === 'nlp' ? 20_000 : 90_000,
    ...over,
  }
}


export type ContentBlock = Record<string, unknown>

function classify(e: unknown): AiUnavailable {
  if (e instanceof AiUnavailable) return e
  const name = (e as { name?: string })?.name ?? ''
  const status = (e as { status?: number })?.status
  // Log the class and status only: never the prompt, the user's text or an uploaded file.
  console.error(`[ai] request failed: ${name}${status ? ` (${status})` : ''}`)
  if (name === 'APIConnectionTimeoutError') return new AiUnavailable('timeout')
  return new AiUnavailable('unavailable')
}

/** Ask the model for JSON matching `schema`, validate it, and return the typed result. Throws AiUnavailable on any failure. */
export async function askStructured<S extends z.ZodType>(
  client: AiClient,
  cfg: AiConfig,
  req: { system: string; content: string | ContentBlock[]; schema: S },
): Promise<z.infer<S>> {
  const params: Record<string, unknown> = {
    model: cfg.model,
    max_tokens: cfg.maxTokens,
    system: req.system,
    messages: [{ role: 'user', content: req.content }],
    json_schema: z.toJSONSchema(req.schema),
  }

  let res: Awaited<ReturnType<AiClient['beta']['messages']['create']>>
  try {
    res = await client.beta.messages.create(params, { timeout: cfg.timeoutMs, maxRetries: 1 })
  } catch (e) {
    throw classify(e)
  }

  if (res.stop_reason === 'refusal') throw new AiUnavailable('refused')
  if (res.stop_reason === 'max_tokens') throw new AiUnavailable('bad_output', 'response was cut off')
  const text = res.content.filter((b) => b.type === 'text').map((b) => b.text ?? '').join('')
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    throw new AiUnavailable('bad_output', 'response was not JSON')
  }
  // Re-validate on our side: never trust the shape (or the values) just because the model was asked for a schema.
  const parsed = req.schema.safeParse(json)
  if (!parsed.success) throw new AiUnavailable('bad_output', 'response did not match the schema')
  return parsed.data
}

/** Strip control characters and cap length on any model-authored text before it reaches a user or a database row. */
export function cleanText(s: string | null | undefined, max: number): string {
  // eslint-disable-next-line no-control-regex
  return (s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
}
