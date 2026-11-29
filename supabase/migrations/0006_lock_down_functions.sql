-- Lock down who can run which database function.
--
-- Why: Supabase lets the public "anon" role (anyone holding the browser key) and every signed-in user call any function in
-- the public schema through the API unless access is removed. Earlier migrations restricted only some of them, so an
-- anonymous visitor could read room availability and run internal helpers such as notify() and audit().
--
-- Rules after this migration:
--   * anon (not signed in) can run NOTHING.
--   * internal helpers, trigger functions and scheduler jobs can be run only by the system (service role / the database owner,
--     which is what the SECURITY DEFINER functions run as).
--   * every other function is for signed-in users; each one checks the caller's role inside, as before.
--
-- IMPORTANT for future migrations: PostgreSQL gives every NEW function a built-in "anyone may run it" right, and that cannot be
-- switched off for a single schema. So end every migration that adds or replaces a function with:
--       select public.lock_down_functions();
-- (and add the new function's name to the `internal` list below if browsers must not call it). scripts/test-db.mjs fails if a
-- function is left runnable by anonymous visitors or if a new browser-callable function was not reviewed on purpose.
-- Safe to run more than once.

-- 1) Stale overloads from earlier versions make the API answer "ambiguous function" (HTTP 300) and break searches.
drop function if exists find_rooms(timestamptz, timestamptz, int, text[], boolean, uuid);
drop function if exists rank_rooms(timestamptz, timestamptz, int, text[], boolean, uuid, boolean, uuid);
drop function if exists book_recurring(uuid, timestamptz, timestamptz, text, text, date, int, boolean);

-- 2) The reusable lock-down. Runs with the caller's own rights (the migration owner), never exposed through the API.
create or replace function lock_down_functions() returns void
language plpgsql as $$
declare
  f record;
  -- Callable only by the system. Trigger functions are added automatically below.
  internal text[] := array[
    'notify', 'audit', 'util_pct', 'util_by_dow', 'no_show_pct',
    'qr_token', 'rank_rooms', 'walk_in', 'record_photo', 'ai_check_and_log', 'schedule_analyze',
    'send_reminders', 'send_photo_reminders', 'release_no_shows', 'escalate_overdue',
    'photo_recipients', '_head_dept', '_safe_time', '_safe_int', '_safe_uuid', 'lock_down_functions'
  ];
  has_anon boolean := exists (select 1 from pg_roles where rolname = 'anon');
  has_auth boolean := exists (select 1 from pg_roles where rolname = 'authenticated');
  has_service boolean := exists (select 1 from pg_roles where rolname = 'service_role');
begin
  for f in
    select p.oid::regprocedure as sig, p.proname, p.prorettype = 'trigger'::regtype as is_trigger
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')   -- leave extension functions alone
  loop
    execute format('revoke all on function %s from public', f.sig);
    if has_anon then execute format('revoke all on function %s from anon', f.sig); end if;
    if f.is_trigger or f.proname = any (internal) then
      if has_auth then execute format('revoke all on function %s from authenticated', f.sig); end if;
    elsif has_auth then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
    if has_service then execute format('grant execute on function %s to service_role', f.sig); end if;
  end loop;
end $$;

select lock_down_functions();

-- 3) Cancel Supabase's explicit default grant to anon for new functions (it does not remove the built-in PUBLIC right, which is
--    why step 2 must be re-run after every migration that adds a function).
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'alter default privileges in schema public revoke execute on functions from anon';
  end if;
end $$;
