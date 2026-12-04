import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { aiConfig, askStructured, makeClient } from '../_shared/ai.ts'
import { corsFor, responder } from '../_shared/http.ts'

const env = (name: string) => Deno.env.get(name)
const cors = corsFor(env('ALLOWED_ORIGIN'))
const reply = responder(cors)
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const input = z.object({ from: day, to: day, scope: z.enum(['campus','department']), department: z.string().uuid().nullable(), building: z.string().uuid().nullable().optional() })
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply({ error: 'POST required' }, 405)
  const args = input.safeParse(await req.json().catch(() => null))
  if (!args.success) return reply({ error: 'Invalid period or scope' }, 400)
  const url = env('SUPABASE_URL')!
  const caller = createClient(url, env('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } })
  const { data: { user } } = await caller.auth.getUser()
  if (!user) return reply({ error: 'Sign in required' }, 401)
  const { from, to, scope, department, building } = args.data
  const { data: d, error } = await caller.rpc('analytics', { p_from: from, p_to: to, p_scope: scope, p_department: department, p_building: building ?? null })
  if (error) return reply({ error: 'This analytics selection is unavailable.' }, 403)
  if (!d.bookings) return reply({ summary: 'No bookings in this period.' })
  const service = createClient(url, env('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: ok } = await service.rpc('ai_check_and_log', { p_user: user.id, p_kind: 'analytics', p_per_min: 3, p_per_day: 30 })
  if (!ok) return reply({ error: 'Summary limit reached. Try again later.' }, 429)
  const facts = [
    `The period contains ${d.bookings} bookings and ${d.booked_hours} booked hours.`,
    `${d.no_show.released} reservations were released as no-shows.`,
    `${d.approvals.pending} approval requests are pending.`,
    `${d.waitlist} requests joined the waitlist.`,
  ]
  if (d.utilization_pct != null) facts.push(`Room utilization was ${d.utilization_pct}%.`)
  try {
    const result = await askStructured(makeClient(env('GEMINI_API_KEY')), aiConfig('nlp',env), {
      system: 'Select the two or three most informative facts for a campus scheduling manager. Return their zero-based indexes in priority order.',
      content: JSON.stringify(facts), schema: z.object({ indexes: z.array(z.number().int()).min(2).max(3) }),
    })
    const selected = [...new Set(result.indexes)].map(i => facts[i]).filter(Boolean)
    if (selected.length < 2) throw new Error('Invalid selection')
    return reply({ summary: selected.join(' ') })
  } catch { return reply({ error: 'AI summary unavailable. The underlying figures remain available.' }, 503) }
})
