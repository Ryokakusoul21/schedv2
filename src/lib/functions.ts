import { supabase } from './supabase'

/** An Edge Function failure with the server's own plain-language message and machine code. */
export class FunctionError extends Error {
  code: string
  constructor(code: string, message: string) {
    super(message)
    this.name = 'FunctionError'
    this.code = code
  }
}

/** Invoke an Edge Function and surface the server's message (not a generic transport error). */
export async function callFunction<T>(name: string, body: unknown): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body: body as Record<string, unknown> })
  if (!error) return data as T
  const res = (error as { context?: Response }).context
  const j = await res?.json?.().catch(() => undefined) as { code?: string; error?: string } | undefined
  throw new FunctionError(j?.code ?? 'error', j?.error ?? error.message)
}
