import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Camera, CheckCircle, Info, ArrowCounterClockwise } from '@phosphor-icons/react'
import { canvasToJpegBase64, photoEligibility, useSubmitPhoto } from '../hooks/usePhotos'
import { Button, Card, ErrorState, SectionTitle, Skeleton } from '../components/ui'
import { FunctionError } from '../lib/functions'

/**
 * One photo of the room after your booking. The in-app camera is the ONLY way to add it (there is deliberately no file
 * picker). The server separately checks the booking is yours, checked in and recent, and that the file is a real photo.
 */
export default function RoomPhoto() {
  const { bookingId = '' } = useParams()
  const elig = useQuery({ queryKey: ['photo-elig', bookingId], queryFn: () => photoEligibility(bookingId), retry: false })
  const submit = useSubmitPhoto()
  const video = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const [camError, setCamError] = useState<string | null>(null)
  const [shot, setShot] = useState<string | null>(null)

  const stop = useCallback(() => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null }, [])
  const start = useCallback(async () => {
    setCamError(null); setShot(null)
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false })
      if (video.current) { video.current.srcObject = stream.current; await video.current.play() }
    } catch {
      setCamError('Camera unavailable. Allow camera access, then retry.')
    }
  }, [])

  useEffect(() => {
    if (elig.isSuccess && !submit.isSuccess) void start()
    return stop
  }, [elig.isSuccess, submit.isSuccess, start, stop])

  const capture = () => {
    const v = video.current, c = canvas.current
    if (!v || !c || !v.videoWidth) return
    c.width = v.videoWidth; c.height = v.videoHeight
    c.getContext('2d')!.drawImage(v, 0, 0)
    setShot(c.toDataURL('image/jpeg', 0.7)); stop()
  }
  const send = async () => {
    if (!canvas.current) return
    submit.mutate({ booking: bookingId, image: await canvasToJpegBase64(canvas.current) })
  }

  return (
    <div className="workspace-page workspace-page--focused space-y-4">
      <SectionTitle>Room photo</SectionTitle>
      {elig.isLoading ? <Skeleton className="h-64" /> : elig.isError ? (
        <ErrorState message={(elig.error as Error).message.replace(/^forbidden: /, '')} />
      ) : submit.isSuccess ? (
        <Card className="space-y-3 p-4">
          <div className="flex items-center gap-2 font-semibold"><CheckCircle size={24} weight="fill" className="text-success" />Photo received</div>
          <p className="text-sm text-ink-soft">{submit.data.message}</p>
          <Link to="/bookings" className="block"><Button className="w-full">Back to My Bookings</Button></Link>
        </Card>
      ) : (
        <>
          <p className="text-sm text-ink-soft">Take one photo of <span className="font-semibold text-ink">{elig.data!.room_name}</span> the way you’re leaving it.</p>
          <Card className="overflow-hidden">
            {shot
              ? <img src={shot} alt="Your photo, ready to send" className="aspect-[4/3] w-full bg-ink object-cover" />
              : <video ref={video} muted playsInline aria-label="Camera viewfinder" className="aspect-[4/3] w-full bg-ink object-cover" />}
          </Card>
          <canvas ref={canvas} hidden />
          {camError && <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-danger">{camError} <button className="font-semibold underline" onClick={() => void start()}>Try again</button></p>}
          {submit.isError && <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-danger">{submit.error instanceof FunctionError ? submit.error.message : 'The photo could not be sent. Please try again.'}</p>}

          {shot ? (
            <div className="grid grid-cols-2 gap-3">
              <Button variant="outline" disabled={submit.isPending} onClick={() => void start()}><ArrowCounterClockwise size={20} />Retake</Button>
              <Button disabled={submit.isPending} onClick={() => void send()}>{submit.isPending ? 'Checking…' : 'Send photo'}</Button>
            </div>
          ) : (
            <Button className="w-full" disabled={!!camError} onClick={capture}><Camera size={22} weight="bold" />Take photo</Button>
          )}
          <p className="flex items-start gap-2 text-xs text-ink-soft"><Info size={16} className="mt-0.5 shrink-0" />Faces are blurred. Deleted after 30–90 days.</p>
        </>
      )}
    </div>
  )
}
