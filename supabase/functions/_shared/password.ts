// Password rules and the temporary-password generator. Pure (no zod, no Deno/Node), so the browser uses the same rules to
// guide people while the Edge Functions enforce them.

export const MIN_PASSWORD_LENGTH = 10
export const MAX_PASSWORD_BYTES = 72 // bcrypt, which Supabase Auth uses, silently ignores everything after 72 bytes

// Easy-to-guess words (checked after lower-casing). Not a full dictionary: a floor, not a ceiling.
const COMMON = ['password', 'passw0rd', 'qwerty', 'letmein', 'welcome', 'iloveyou', 'changeme', 'admin123', '12345678', 'abc123', 'granby', 'gsct', 'roomwise']

/** Returns a plain-English reason the password is not acceptable, or null when it is fine. */
export function validateNewPassword(next: string, ctx: { email: string; current?: string }): string | null {
  if (typeof next !== 'string') return 'Enter a password.'
  if (next.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`
  if (new TextEncoder().encode(next).length > MAX_PASSWORD_BYTES) return `Use at most ${MAX_PASSWORD_BYTES} characters.`
  if (!/[A-Za-z]/.test(next) || !/[0-9]/.test(next)) return 'Include at least one letter and one number.'
  if (ctx.current !== undefined && next === ctx.current) return 'Choose a different password from your current one.'
  const local = (ctx.email ?? '').split('@')[0].toLowerCase()
  if (local.length >= 3 && next.toLowerCase().includes(local)) return 'Don’t use your email name inside your password.'
  const lower = next.toLowerCase()
  if (COMMON.some((w) => lower.includes(w))) return 'That password is too easy to guess. Pick something less common.'
  if (/^(.)\1+$/.test(next)) return 'That password is too repetitive.'
  return null
}

// No look-alike characters (0/O, 1/l/I) so a temporary password can be read out or typed without mistakes.
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ', LOWER = 'abcdefghijkmnopqrstuvwxyz', DIGITS = '23456789', SYMBOLS = '!@#$%&*?'

/** Uniform random integer in [0, max) from the platform's cryptographic generator (rejection sampling, no modulo bias). */
export function secureRandomInt(max: number): number {
  const limit = Math.floor(0x1_0000_0000 / max) * max
  const buf = new Uint32Array(1)
  do { crypto.getRandomValues(buf) } while (buf[0] >= limit)
  return buf[0] % max
}

/** A random temporary password with at least one of each character class. `randomInt` is injectable for tests. */
export function generateTempPassword(randomInt: (max: number) => number = secureRandomInt, length = 14): string {
  const pick = (set: string) => set[randomInt(set.length)]
  const all = UPPER + LOWER + DIGITS + SYMBOLS
  const chars = [pick(UPPER), pick(LOWER), pick(DIGITS), pick(SYMBOLS)]
  while (chars.length < length) chars.push(pick(all))
  for (let i = chars.length - 1; i > 0; i--) { const j = randomInt(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]] } // Fisher-Yates
  return chars.join('')
}
