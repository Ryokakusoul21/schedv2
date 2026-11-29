import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { fmtRange, parseRange } from '../lib/format'
import { ConfirmButton, FormError } from './form'
import { Card } from './ui'

export function VenueReservations() {
  const cache = useQueryClient()
  const bookings = useQuery({
    queryKey: ['venue-bookings'],
    queryFn: async () => {
      const { data, error } = await supabase.from('venue_bookings').select('id,campus,venue,title,time_range,cancelled').order('time_range', { ascending: false })
      if (error) throw new Error(error.message)
      return data
    },
  })
  const cancel = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('cancel_venue_booking', { p_id: id })
      if (error) throw new Error(error.message)
    },
    onSuccess: () => Promise.all([cache.invalidateQueries({ queryKey: ['venue-bookings'] }), cache.invalidateQueries({ queryKey: ['venue-day'] })]),
  })
  return <>
    <FormError error={bookings.error ?? cancel.error} />
    {bookings.data?.map(b => <Card key={b.id} className="space-y-2 p-4">
      <div className="font-semibold">{b.campus} {b.venue}</div>
      <p>{b.title}</p><p>{fmtRange(b.time_range)}</p>
      <span className="block text-sm">{b.cancelled ? 'Cancelled' : 'Confirmed'}</span>
      {!b.cancelled && parseRange(b.time_range).end.getTime() > Date.now() &&
        <ConfirmButton label="Cancel" confirmLabel="Confirm cancel" disabled={cancel.isPending} onConfirm={() => cancel.mutate(b.id)} />}
    </Card>)}
  </>
}
