import { CheckSquareOffset, Lightning } from '@phosphor-icons/react'
import { useAuth } from '../lib/auth'
import { useApprovals } from '../hooks/useApprovals'
import { useDecide } from '../hooks/useData'
import { useProvisional, useRevokeProvisional } from '../hooks/useStaffData'
import { Button, Card, EmptyState, ErrorState, SectionTitle, Skeleton } from '../components/ui'
import { ConfirmButton } from '../components/form'
import { fmtRange, fmtDate } from '../lib/format'

export default function Approvals() {
  const { profile } = useAuth()
  const decide = useDecide()
  const prov = useProvisional(profile?.department_id)
  const revoke = useRevokeProvisional()
  const q = useApprovals()

  return (
    <div className="workspace-page staff-workspace approval-workspace space-y-4">
      <header className="staff-page-heading"><h1>Approvals</h1></header>
      {q.isLoading ? (
        [0, 1].map((i) => <Skeleton key={i} className="h-28" />)
      ) : q.isError ? (
        <ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} />
      ) : !q.data?.length ? (
        <Card><EmptyState icon={<CheckSquareOffset size={24} />} title="Nothing waiting" hint="New requests for your department’s rooms appear here." /></Card>
      ) : (
        q.data.map((r) => (
          <Card key={r.id} className="approval-entry p-4">
            <div>
              <div className="font-semibold">{r.bookings.rooms.name}</div>
              <div className="text-sm text-ink-soft">{r.bookings.profiles.full_name} · {r.bookings.title}</div>
              <div className="text-sm text-ink-soft">{fmtRange(r.bookings.time_range)}</div>
              <p className="mt-2 text-xs text-warning">Respond by {fmtDate(new Date(r.respond_by))}</p>
              {r.count > 1 && <div className="mt-1 text-sm font-semibold text-warning">Repeats — your decision applies to all {r.count} dates</div>}
            </div>
            <div className="approval-actions">
              <Button className="min-h-10 flex-1" disabled={decide.isPending} onClick={() => decide.mutate({ booking: r.bookings.id, approve: true }, { onSuccess: () => q.refetch() })}>Approve</Button>
              <Button variant="outline" className="min-h-10 flex-1" disabled={decide.isPending} onClick={() => decide.mutate({ booking: r.bookings.id, approve: false }, { onSuccess: () => q.refetch() })}>Decline</Button>
            </div>
          </Card>
        ))
      )}
      {decide.isError && <p role="alert" className="text-sm text-danger">{(decide.error as Error).message}</p>}

      {!!prov.data?.length && (
        <>
          <div className="pt-4"><SectionTitle>Walk-ins in your rooms</SectionTitle></div>
          <p className="-mt-1 text-sm text-ink-soft">These started immediately. Revoke one if the room is needed.</p>
          {prov.data.map((b) => (
            <Card key={b.id} className="flex items-center gap-3 p-4">
              <Lightning size={22} className="shrink-0 text-warning" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{b.rooms.name}</div>
                <div className="truncate text-sm text-ink-soft">{b.profiles.full_name}</div>
                <div className="text-sm text-ink-soft">{fmtRange(b.time_range)}</div>
              </div>
              <ConfirmButton label="Revoke" confirmLabel="Confirm" onConfirm={() => revoke.mutate(b.id)} disabled={revoke.isPending} />
            </Card>
          ))}
          {revoke.isError && <p role="alert" className="text-sm text-danger">{(revoke.error as Error).message}</p>}
        </>
      )}
    </div>
  )
}
