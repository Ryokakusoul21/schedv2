import { useId, useState } from 'react'

export const bookingHour = (h: number) => `${h % 12 || 12}:00 ${h < 12 ? 'AM' : 'PM'}`

/** Every hour remains focusable, including zero activity. Focus and touch expose exact values. */
export function BookingActivityChart({ values }: { values: number[] }) {
  const [active, setActive] = useState<number | null>(null)
  const id = useId()
  const max = Math.max(...values, 1)
  const total = values.reduce((n, v) => n + v, 0)
  const peak = Math.max(...values)
  const peakHours = values.flatMap((n, h) => n === peak ? [h] : [])
  return <div className="activity-chart">
    <div className="activity-summary"><div><strong>{total.toLocaleString()}</strong><span>booking starts</span></div><span>Last 30 days</span></div>
    <p className="activity-insight">{peakHours.length === 1 ? <>Busiest start hour: <strong>{bookingHour(peakHours[0])}</strong> · {peak} {peak === 1 ? 'booking' : 'bookings'}</> : <>{peakHours.length} hours share the peak · {peak} {peak === 1 ? 'booking' : 'bookings'} each</>}</p>
    <div className="activity-plot" onMouseLeave={() => setActive(null)}>
      <div className="activity-grid" aria-hidden="true"><span>{max}</span><span>{Math.round(max / 2)}</span><span>0</span></div>
      {active !== null && <div className="activity-tooltip" role="tooltip" id={id}><strong>{bookingHour(active)}</strong><span>{values[active]} {values[active] === 1 ? 'booking' : 'bookings'}</span></div>}
      <div className="activity-bars" role="group" aria-label="Bookings by start hour, last 30 days, Philippine time">
        {values.map((n, h) => <button key={h} type="button" aria-label={`${bookingHour(h)}: ${n} ${n === 1 ? 'booking' : 'bookings'}`} aria-describedby={active === h ? id : undefined} onMouseEnter={() => setActive(h)} onFocus={() => setActive(h)} onBlur={() => setActive(null)} onClick={() => setActive(h)} onKeyDown={e => { if (e.key === 'Escape') setActive(null) }} className={active === h ? 'is-active' : undefined}><span style={{ height: `${n / max * 100}%`, opacity: active === h ? 1 : .55 + n / max * .45 }} /></button>)}
      </div>
    </div>
    <div className="activity-labels" aria-hidden="true">{[0, 6, 12, 18, 23].map(h => <span key={h}>{h === 0 ? '12 AM' : h === 12 ? '12 PM' : h === 23 ? '11 PM' : h < 12 ? '6 AM' : '6 PM'}</span>)}</div>
    <p className="overview-note">Bookings by start hour</p>
  </div>
}
