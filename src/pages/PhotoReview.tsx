import { useState } from 'react'
import { Sparkle } from '@phosphor-icons/react'
import { useReviewPhoto, useReviewQueue, useSignedUrl, type ReviewRow } from '../hooks/usePhotos'
import { Button, Card, EmptyState, ErrorState, SectionTitle, Skeleton, cx } from '../components/ui'
import { FormError, inputCls } from '../components/form'

const label = { clean: 'Looks clean', needs_attention: 'Needs attention', unclear: 'Unclear' } as const

function Picture({ bucket, path, alt }: { bucket: 'room-photos' | 'room-reference'; path: string | null; alt: string }) {
  const url = useSignedUrl(bucket, path)
  if (!path) return <div className="grid aspect-[4/3] place-items-center rounded-xl bg-surface-muted text-xs text-ink-soft">No reference photo</div>
  if (url.isLoading) return <Skeleton className="aspect-[4/3]" />
  if (url.isError || !url.data) return <div className="grid aspect-[4/3] place-items-center rounded-xl bg-surface-muted text-xs text-ink-soft">Unavailable</div>
  return <img src={url.data} alt={alt} loading="lazy" className="aspect-[4/3] w-full rounded-xl object-cover" />
}

function ReviewCard({ r }: { r: ReviewRow }) {
  const review = useReviewPhoto()
  const [note, setNote] = useState('')
  const decide = (result: 'clean' | 'needs_attention') => review.mutate({ photo: r.id, result, note: note.trim() || undefined })
  return (
    <Card className={cx('space-y-3 p-4', r.contested && 'border-warning')}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate font-semibold">{r.rooms.name}</div>
          <div className="text-sm text-ink-soft">{r.profiles.full_name} · {new Date(r.taken_at).toLocaleString('en-PH', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' })}</div>
        </div>
        <span className={cx('shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold', r.ai_result === 'needs_attention' ? 'bg-accent-light text-warning' : 'bg-surface-muted text-ink-soft')}>
          Automatic check: {r.ai_result ? label[r.ai_result] : '—'}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div><div className="mb-1 text-xs font-medium text-ink-soft">After the booking</div><Picture bucket="room-photos" path={r.storage_path} alt={`${r.rooms.name} after the booking`} /></div>
        <div><div className="mb-1 text-xs font-medium text-ink-soft">Usual look</div><Picture bucket="room-reference" path={r.rooms.reference_photo_path} alt={`${r.rooms.name} reference`} /></div>
      </div>
      {r.ai_notes && <p className="text-sm text-ink-soft">{r.ai_notes}</p>}
      {r.contested && <p className="rounded-xl bg-accent-light p-3 text-sm text-warning"><span className="font-semibold">Contested:</span> “{r.contest_reason}”</p>}
      <p className="text-xs text-ink-soft">Your decision overrides the automatic check.</p>
      <input aria-label="Optional note to the person who took the photo" placeholder="Optional note to them" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} />
      <FormError error={review.error} />
      <div className="grid grid-cols-2 gap-2">
        <Button className="min-h-11" disabled={review.isPending} onClick={() => decide('clean')}>Looks clean</Button>
        <Button variant="outline" className="min-h-11" disabled={review.isPending} onClick={() => decide('needs_attention')}>Needs attention</Button>
      </div>
    </Card>
  )
}

export default function PhotoReview() {
  const q = useReviewQueue()
  return (
    <div className="workspace-page workspace-page--form space-y-3">
      <SectionTitle>Room photos to review</SectionTitle>
      {q.isLoading ? [0, 1].map((i) => <Skeleton key={i} className="h-72" />) : q.isError ? (
        <ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} />
      ) : !q.data?.length ? (
        <Card><EmptyState icon={<Sparkle size={24} />} title="Nothing to review" hint="Flagged or unclear photos from your rooms appear here." /></Card>
      ) : q.data.map((r) => <ReviewCard key={r.id} r={r} />)}
    </div>
  )
}
