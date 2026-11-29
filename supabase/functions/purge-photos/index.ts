// Edge Function: delete cleanliness photos past their retention date (30-90 days, set per photo). Called by pg_cron.
// Storage files are deleted through the Storage API (deleting storage.objects rows in SQL would leave the file behind).
// Secrets: CRON_SECRET.
import { createClient } from '@supabase/supabase-js'

const env = (k: string) => Deno.env.get(k) ?? ''

Deno.serve(async (req) => {
  const secret = env('CRON_SECRET')
  if (!secret || req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 })

  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'))
  const { data: due, error } = await db.from('room_photos').select('id,storage_path').lt('delete_after', new Date().toISOString()).limit(200)
  if (error) return new Response(error.message, { status: 500 })
  if (!due?.length) return Response.json({ deleted: 0 })

  // Remove the files first; only rows whose file is gone are deleted, so a failure is retried on the next run.
  const { error: rmErr } = await db.storage.from('room-photos').remove(due.map((d) => d.storage_path))
  if (rmErr) return new Response(rmErr.message, { status: 500 })
  const { error: delErr } = await db.from('room_photos').delete().in('id', due.map((d) => d.id))
  if (delErr) return new Response(delErr.message, { status: 500 })
  return Response.json({ deleted: due.length })
})
