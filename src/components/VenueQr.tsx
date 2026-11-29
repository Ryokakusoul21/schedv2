import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Printer } from '@phosphor-icons/react'
import QRCode from 'qrcode'
import { printDocument } from '../lib/print'
import { supabase } from '../lib/supabase'
import { useView } from '../lib/view'
import type { Venue } from '../hooks/useVenues'
import { ConfirmButton, FormError } from './form'
import { Button, Skeleton } from './ui'
import { Dialog } from './Dialog'

async function readVenueSign(venue: Venue) {
  const { data, error } = await supabase.from('venue_qr_codes').select('token,typed_code')
    .eq('venue_id', venue.id).single()
  if (error) throw new Error(error.message)
  const image = await QRCode.toDataURL(new URL('/v/' + data.token, location.origin).href, {
    width: 640, margin: 4, color: { dark: '#152238', light: '#FFFFFF' },
  })
  return { token: String(data.token), typedCode: String(data.typed_code), image }
}

export async function printVenueQr(venue: Venue) {
  const name = venue.campus + ' ' + venue.kind
  const sign = await readVenueSign(venue)
  const doc = document.implementation.createHTMLDocument(name)
  doc.body.style.cssText = 'font:18px Arial;text-align:center;margin:20mm'
  const title = doc.createElement('h1'); title.textContent = name
  const image = doc.createElement('img'); image.src = sign.image; image.width = 280; image.alt = name
  const caption = doc.createElement('p'); caption.textContent = 'Scan to view venue details and timetable'
  const code = doc.createElement('strong'); code.textContent = 'Typed code: ' + sign.typedCode
  doc.body.append(title, image, caption, code)
  await printDocument(doc)
}

export function VenueQr({ venue }: { venue: Venue }) {
  const { view } = useView()
  const [printError, setPrintError] = useState<unknown>()
  const qr = useQuery({ queryKey: ['venue-sign', venue.id], queryFn: () => readVenueSign(venue) })
  const regenerate = useMutation({
    mutationFn: async (token: string) => {
      const { error } = await supabase.rpc('regenerate_venue_qr', { p_venue: venue.id, p_old_token: token })
      if (error) throw new Error(error.message)
    },
    onSettled: async () => { await qr.refetch() },
  })
  const sign = qr.isError || regenerate.isPending || qr.isFetching ? undefined : qr.data
  return <div className="space-y-2 text-center">
    <div className="text-left text-sm font-medium">QR code</div>
    {sign ? <>
      <img className="mx-auto aspect-square w-full max-w-[240px]" src={sign.image} alt={`QR code for ${venue.campus} ${venue.kind}`} />
      <p className="text-sm text-ink-soft">Typed code: <strong className="tracking-widest text-ink">{sign.typedCode}</strong></p>
    </> : !qr.isError && <Skeleton className="mx-auto aspect-square w-full max-w-[240px]" />}
    <FormError error={qr.error ?? regenerate.error ?? printError} />
    {qr.isError && <Button type="button" variant="ghost" onClick={() => qr.refetch()}>Retry QR code</Button>}
    <Button type="button" variant="outline" disabled={!sign} onClick={() => { setPrintError(null); void printVenueQr(venue).catch(setPrintError) }}><Printer size={18} />Print {venue.kind.toLowerCase()} QR</Button>
    {view === 'registrar' && <>
      <p className="text-xs text-ink-soft">Regenerating replaces the printed QR and typed code.</p>
      <ConfirmButton label="Revoke and regenerate" confirmLabel="Confirm regeneration" disabled={!sign} onConfirm={() => sign && regenerate.mutate(sign.token)} />
    </>}
  </div>
}

export function VenueQrDialog({ venue, close }: { venue: Venue; close: () => void }) {
  const name = venue.campus + ' ' + venue.kind
  return <Dialog title={`${venue.kind} QR code · ${name}`} onClose={close}>
    <p className="mb-5 text-sm text-ink-soft">Print this code and place it at the {venue.kind.toLowerCase()} entrance.</p>
    <VenueQr venue={venue} />
  </Dialog>
}
