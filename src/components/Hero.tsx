import type { ReactNode } from 'react'
import { BuildingIllustration } from './Illustration'
import { Skeleton } from './ui'
import { todayLong } from '../lib/format'

/** Compact blue header for the Super Administrator and Registrar dashboards, aligned with their content. */
export function Hero({ name, sub, loading }: { name?: string; sub?: ReactNode; loading?: boolean }) {
  return (
    <section className="workspace-hero">
      <div className="workspace-hero-copy">
        {loading ? (
          <Skeleton className="h-16 w-48 !bg-white/20" />
        ) : (
          <>
            <h1 className="workspace-hero-title">Good day, {name ?? 'there'}</h1>
            <p className="mt-1 text-sm text-white/80">{todayLong()}</p>
            {sub && <p className="text-sm text-white/80">{sub}</p>}
          </>
        )}
      </div>
      <BuildingIllustration className="workspace-hero-building" />
    </section>
  )
}

export function Page({ children }: { children: ReactNode }) {
  return <div className="workspace-dashboard-content">{children}</div>
}
