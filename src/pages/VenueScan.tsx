import { Navigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { venueToken, venueTypedCode } from '../lib/qr'
import { Card, ErrorState, Skeleton } from '../components/ui'

export default function VenueScan() {
  const { code = '' } = useParams()
  const token = venueToken.test(code)
  const valid = token || venueTypedCode.test(code)
  const result = useQuery({
    queryKey: ['venue-scan', code], enabled: valid, gcTime: 0, refetchOnMount: 'always',
    queryFn: async () => {
      const { data, error } = await supabase.from('venue_qr_codes').select('venue_id')
        .eq(token ? 'token' : 'typed_code', code).maybeSingle()
      if (error) throw new Error(error.message)
      return data
    },
  })
  if (valid && result.isFetching) return <Skeleton className="h-24" />
  if (result.isError) return <ErrorState message={result.error.message} onRetry={() => result.refetch()} />
  if (!result.data) return <Card className="p-5">This venue code is invalid or has been revoked. Use the latest sign from the registrar.</Card>
  return <Navigate to={'/venues/' + result.data.venue_id} replace />
}
