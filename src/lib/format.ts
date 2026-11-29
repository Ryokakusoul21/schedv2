const TZ = 'Asia/Manila'
/** Postgres tstzrange text: ["2026-11-19 09:00:00+00","2026-11-19 10:00:00+00") */
export function parseRange(r: string): { start: Date; end: Date } {
  const bounds = r.trim().match(/^[[(](.*)[)\]]$/)
  const m = bounds?.[1].match(/^["']?([^"',]+)["']?,["']?([^"',]+)["']?$/)
  if (!m) throw new Error('bad range')
  // PostgreSQL emits hour-only offsets (+00 / +08); browsers require +00:00.
  const instant = (value: string) => {
    const date = new Date(value.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00'))
    if (!Number.isFinite(date.getTime())) throw new Error('bad range')
    return date
  }
  return { start: instant(m[1]), end: instant(m[2]) }
}
export const fmtTime = (d: Date) => d.toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit', timeZone: TZ })
export const fmtDate = (d: Date) => d.toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric', timeZone: TZ })
export const fmtRange = (r: string) => { const { start, end } = parseRange(r); return `${fmtDate(start)} · ${fmtTime(start)} – ${fmtTime(end)}` }
export const todayLong = () => new Date().toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric', timeZone: TZ })

const parts = (iso: string, locale: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: TZ, ...o }).format(new Date(iso))
/** ISO instant -> Manila calendar date (YYYY-MM-DD) and 24h time (HH:MM) for form inputs. */
export const manilaDate = (iso: string) => parts(iso, 'en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' })
export const manilaTime = (iso: string) => parts(iso, 'en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })
export const fmtDay = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric' })
