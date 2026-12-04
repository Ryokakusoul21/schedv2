// Tiny helpers shared by the AI Edge Functions. No Deno globals, so it also type-checks in the app project.
export const corsFor = (origin: string | undefined) => ({
  'Access-Control-Allow-Origin': origin || '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
})

export const responder = (cors: Record<string, string>) => (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

/** Database errors are written for people ("forbidden: not your booking"); drop the machine prefix. */
export const friendly = (message: string) => message.replace(/^(forbidden|conflict): /, '')

/** Roles that may book rooms (and so may use the room-search assistant). */
export const BOOKER_ROLES = ['faculty', 'dept_head']
