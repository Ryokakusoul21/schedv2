import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, EnvelopeSimple, DeviceMobile } from '@phosphor-icons/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useView } from '../lib/view'
import { useAuth } from '../lib/auth'
import { disablePush, enablePush, getPushState, type PushState } from '../lib/push'
import { useNotifications, useDecide } from '../hooks/useData'
import { Button, Card, EmptyState, ErrorState, SectionTitle, Skeleton, cx } from '../components/ui'
import { FormError } from '../components/form'

import { action, type Payload } from '../lib/notify'

export function NotificationSettings() {
  const { profile } = useAuth()
  const qc = useQueryClient()
  const [push, setPush] = useState<PushState | null>(null)
  const refresh = () => getPushState().then(setPush)
  useEffect(() => { void refresh() }, [])
  const email = useMutation({
    mutationFn: async (on: boolean) => { const { error } = await supabase.rpc('set_email_notifications', { p_on: on }); if (error) throw new Error(error.message) },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['profile'] }),
  })
  const pushM = useMutation({ mutationFn: async (on: boolean) => (on ? enablePush() : disablePush()), onSettled: refresh })
  const emailOn = profile?.email_notifications ?? true

  return (
    <Card className="divide-y divide-line">
      <label className="flex min-h-14 items-center gap-3 px-4 py-2">
        <EnvelopeSimple size={22} className="text-primary" />
        <span className="flex-1 text-sm font-medium">Email me about bookings and approvals</span>
        <input type="checkbox" className="h-5 w-5" checked={emailOn} disabled={email.isPending} onChange={(e) => email.mutate(e.target.checked)} aria-label="Email notifications" />
      </label>
      {push && push !== 'unsupported' && push !== 'unconfigured' && (
        <div className="flex min-h-14 items-center gap-3 px-4 py-2">
          <DeviceMobile size={22} className="text-primary" />
          <span className="flex-1 text-sm font-medium">
            Push notifications on this device
            {push === 'denied' && <span className="block text-xs font-normal text-danger">Blocked in your browser settings.</span>}
          </span>
          {push !== 'denied' && (
            <Button variant={push === 'enabled' ? 'outline' : 'solid'} className="min-h-10 px-3 text-sm" disabled={pushM.isPending} onClick={() => pushM.mutate(push !== 'enabled')}>
              {push === 'enabled' ? 'Turn off' : 'Turn on'}
            </Button>
          )}
        </div>
      )}
      <div className="px-4"><FormError error={email.error ?? pushM.error} /></div>
    </Card>
  )
}

export default function Notifications() {
  const { view } = useView()
  const q = useNotifications()
  const qc = useQueryClient()
  const decide = useDecide()
  const markRead = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries(),
  })

  return (
    <div className="workspace-page workspace-page--form space-y-3">
      <SectionTitle>Notifications</SectionTitle>
      <NotificationSettings />
      {q.isLoading ? (
        [0, 1, 2].map((i) => <Skeleton key={i} className="h-16" />)
      ) : q.isError ? (
        <ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} />
      ) : !q.data?.length ? (
        <Card><EmptyState icon={<Bell size={24} />} title="You’re all caught up" /></Card>
      ) : (
        q.data.map((n) => {
          const p = n.payload as Payload
          const a = action(n.type, p)
          return (
            <Card key={n.id} className={cx('p-4', !n.read_at && 'border-primary/40')}>
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{n.title}</div>
                  {n.body && <div className="text-sm text-ink-soft">{n.body}</div>}
                  {a && !(view === 'registrar' && a.to.startsWith('/book')) && <Link to={a.to} onClick={() => !n.read_at && markRead.mutate(n.id)} className="mt-1 inline-block text-sm font-semibold text-primary">{a.label}</Link>}
                </div>
                {!n.read_at && <button className="text-xs font-semibold text-primary" onClick={() => markRead.mutate(n.id)}>Mark read</button>}
              </div>
              {(n.type === 'approval_request' || n.type === 'approval_reminder') && p.booking_id && (
                <div className="mt-3 flex gap-2">
                  <Button className="min-h-10 flex-1" disabled={decide.isPending} onClick={() => decide.mutate({ booking: p.booking_id!, approve: true })}>Approve</Button>
                  <Button variant="outline" className="min-h-10 flex-1" disabled={decide.isPending} onClick={() => decide.mutate({ booking: p.booking_id!, approve: false })}>Decline</Button>
                </div>
              )}
            </Card>
          )
        })
      )}
      {decide.isError && <p role="alert" className="text-sm text-danger">{(decide.error as Error).message}</p>}
    </div>
  )
}
