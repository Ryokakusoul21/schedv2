-- Scheduler for RoomWise background jobs. Run ONCE in the Supabase SQL editor (not a migration: it needs
-- project-specific values and the pg_cron / pg_net / vault extensions enabled under Database -> Extensions).
--
-- Before running:
--   1. Enable pg_cron and pg_net.
--   2. Pick a long random string and store it in two places:
--        supabase secrets set CRON_SECRET=<that string>
--        select vault.create_secret('<that string>', 'cron_secret');
--   3. Replace <PROJECT_REF> below.

-- Turn on the extensions this script needs (safe to repeat). If your project refuses, enable pg_cron and pg_net under
-- Database -> Extensions instead, then run the rest.
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Release bookings with no check-in 15 minutes after start (also notifies the waitlist).
select cron.schedule('rw-release-no-shows', '* * * * *', $$ select public.release_no_shows() $$);

-- Escalate approval requests the head has not answered by their deadline. Never auto-approves.
select cron.schedule('rw-escalate-overdue', '*/10 * * * *', $$ select public.escalate_overdue() $$);

-- Booking reminders (10-30 min before start) and approver deadline reminders.
select cron.schedule('rw-send-reminders', '* * * * *', $$ select public.send_reminders() $$);

-- Deliver in-app notification emails through the authenticated Vercel API route.
select cron.schedule('rw-deliver-notification-emails', '* * * * *', $$
  select net.http_post(
    url     := 'https://<VERCEL_APP_HOST>/api/deliver-notification-emails',
    headers := jsonb_build_object('x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body    := '{}'::jsonb
  )
$$);

-- Deliver Web Push notifications through the Supabase Edge Function.
select cron.schedule('rw-deliver-notifications', '* * * * *', $$
  select net.http_post(
    url     := 'https://<PROJECT_REF>.supabase.co/functions/v1/deliver-notifications',
    headers := jsonb_build_object('x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body    := '{}'::jsonb
  )
$$);

-- Ask people for the post-use room photo (once per booking, 2-120 minutes after it ends).
select cron.schedule('rw-photo-reminders', '*/5 * * * *', $$ select public.send_photo_reminders() $$);

-- Delete room photos past their retention date (30-90 days). Files are removed through the Storage API.
select cron.schedule('rw-purge-photos', '17 3 * * *', $$
  select net.http_post(
    url     := 'https://<PROJECT_REF>.supabase.co/functions/v1/purge-photos',
    headers := jsonb_build_object('x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body    := '{}'::jsonb
  )
$$);

-- To remove a job:  select cron.unschedule('rw-send-reminders');
