import { useState } from 'react'
import { CalendarDots, UploadSimple } from '@phosphor-icons/react'
import { useAuth } from '../lib/auth'
import { useDeptClasses } from '../hooks/useStaffData'
import { ScheduleImport } from '../components/ScheduleImport'
import { SavedAnswers } from '../components/SavedAnswers'
import { Button, Card, EmptyState, ErrorState, SectionTitle, Skeleton, cx } from '../components/ui'
import { fmtRange } from '../lib/format'

export default function Schedule() {
  const { profile } = useAuth()
  const q = useDeptClasses(profile?.department_id)
  const [importing, setImporting] = useState(false)
  const close = () => { setImporting(false); void q.refetch() }

  return (
    <div className="workspace-page staff-workspace schedule-workspace space-y-3">
      <SectionTitle action={!importing && !!profile?.department_id && <Button className="min-h-10 px-3 text-sm" onClick={() => setImporting(true)}><UploadSimple size={18} weight="bold" /> Import schedule</Button>}>Class schedule</SectionTitle>
      {!importing && !!profile?.department_id && <SavedAnswers />}
      {importing ? <ScheduleImport onClose={close} /> : !profile?.department_id ? (
        <Card><EmptyState icon={<CalendarDots size={24} />} title="No department assigned" hint="Ask your Super Administrator to assign one." /></Card>
      ) : q.isLoading ? (
        [0, 1, 2].map((i) => <Skeleton key={i} className="h-16" />)
      ) : q.isError ? (
        <ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} />
      ) : !q.data?.length ? (
        <Card><EmptyState icon={<CalendarDots size={24} />} title="No upcoming class reservations" hint="Reserve class rooms for the semester." action={<Button className="mt-1 min-h-10" onClick={() => setImporting(true)}>Import schedule</Button>} /></Card>
      ) : (
        q.data.map((c) => (
          <Card key={c.id} className="schedule-entry flex items-center gap-3 p-4">
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold">{c.title}</div>
              <div className="truncate text-sm text-ink-soft">{c.rooms.name}</div>
              <div className="text-sm text-ink-soft">{fmtRange(c.time_range)}</div>
            </div>
            {c.status === 'pending' && <span className={cx('rounded-full bg-accent-light px-2.5 py-1 text-xs font-semibold text-warning')}>Needs approval</span>}
          </Card>
        ))
      )}
    </div>
  )
}
