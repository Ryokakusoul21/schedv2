import { cx } from './ui'

/** Vertical bars. `max` defaults to 100 for percentages. Accessible: summarised for screen readers. */
export function ColumnChart({ values, labels, max = 100, unit = '%', label }: { values: number[]; labels: string[]; max?: number; unit?: string; label: string }) {
  const top = Math.max(max, ...values, 1)
  const summary = values.map((v, i) => `${labels[i]} ${v}${unit}`).join(', ')
  return (
    <div role="img" aria-label={`${label}: ${summary}`}>
      <div className="flex h-40 items-end gap-1 md:h-48" aria-hidden>
        {values.map((v, i) => (
          <div key={i} className="flex h-full min-w-0 flex-1 flex-col justify-end" title={`${labels[i]}: ${v}${unit}`}>
            <div className={cx('w-full rounded-t-md transition-[height] duration-200', v > 0 ? 'bg-primary' : 'bg-surface-muted')} style={{ height: `${Math.max((v / top) * 100, v > 0 ? 4 : 2)}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-1 text-xs text-ink-soft" aria-hidden>
        {labels.map((l, i) => <span key={i} className="min-w-0 flex-1 text-center">{l}</span>)}
      </div>
    </div>
  )
}

/** Horizontal bars with a name and value per row. */
export function BarList({ items, unit = '%', empty = 'No data yet' }: { items: { name: string; pct: number }[]; unit?: string; empty?: string }) {
  if (!items.length) return <p className="py-3 text-sm text-ink-soft">{empty}</p>
  return (
    <ul className="space-y-3">
      {items.map((it) => (
        <li key={it.name}>
          <div className="mb-1 flex justify-between gap-2 text-sm"><span className="truncate">{it.name}</span><span className="font-semibold">{it.pct}{unit}</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-surface-muted" role="presentation">
            <div className="h-full rounded-full bg-primary transition-[width] duration-200" style={{ width: `${Math.min(it.pct, 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}
