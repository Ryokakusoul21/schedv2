import { callFunction } from '../lib/functions'
import type { NlpResult } from '../../supabase/functions/_shared/nlp.ts'

export type AssistantReply = NlpResult
export type ResolvedQuery = Extract<NlpResult, { type: 'query' }>['query']
export interface Turn { role: 'user' | 'assistant'; text: string }

/**
 * Ask the server to understand a message. The reply is only ever a clarifying question, a polite refusal, or a
 * validated search query: the model cannot book or change anything.
 */
export const askAssistant = (message: string, history: Turn[]) =>
  callFunction<AssistantReply>('nlp-booking', { message, history: history.slice(-6) })
