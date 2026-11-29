/**
 * Decide whether a scanned QR value is one of OUR room links, and return the in-app route to open.
 * Anything else (another site, javascript: URLs, odd paths, malformed tokens) returns null and is never followed.
 * Pure function: the caller passes the app's own origin.
 */
export const venueToken = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
export const venueTypedCode = /^V:(GMC|GMS|ABC|ABS)[1-9][0-9]*$/

export function routeFromQr(raw: string, origin: string): string | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 300) return null
  let u: URL
  try { u = new URL(raw.trim(), origin) } catch { return null }
  // Resolving against our origin means relative links stay ours, while "//evil.com/..." or "https://evil.com/..." do not.
  if (u.origin !== origin || u.username || u.password) return null
  if (/^\/venues\/(granby-main|annex-b)-(court|stage)$/.test(u.pathname)) return u.pathname
  if (u.pathname.startsWith('/v/') && venueToken.test(u.pathname.slice(3))) return u.pathname
  const m = u.pathname.match(/^\/r\/([A-Za-z0-9_-]{1,40})$/)
  if (!m) return null
  const t = u.searchParams.get('t')
  if (t === null) return `/r/${m[1]}`
  // The signed token is 24 hex characters; a present-but-malformed token is rejected, not silently dropped.
  return /^[a-f0-9]{24}$/.test(t) ? `/r/${m[1]}?t=${t}` : null
}
