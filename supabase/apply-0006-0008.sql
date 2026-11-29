-- RoomWise: apply migrations 0006 (function lock-down), 0007 (privacy) and 0008 (admin-issued credentials) in ONE paste.
-- Run it once in the Supabase SQL editor. 0006 is repeatable, so it is safe even if 0006 was applied before (an older copy of it
-- did not create the lock_down_functions() helper that 0007 and 0008 call, which is why running them alone failed).
-- Do not ALSO run "supabase db push" for these three, or the second run will fail with "column already exists".

-- ======== 0006_lock_down_functions.sql ========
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

-- ======== 0007_privacy.sql ========
-- Privacy: you see only what your job needs.
--
--   * bookings: your own; ones you approve; ones in rooms you review (the owning department's head/deputy, or the registrar for
--     Shared rooms); and your department's classes if you are a Dept. Head. Everyone else's bookings are invisible. Availability
--     for booking still works because it is computed by functions (room_status_now, find_rooms, room_scan), which return no
--     names or reasons.
--   * profiles: your own row; people whose bookings/photos you are allowed to see (so an approver sees the requester's NAME);
--     the registrar also sees Dept. Heads (to assign them). The EMAIL column is hidden from every signed-in user, and only the
--     admin can read emails, through admin_users().
--   * audit_log: the admin sees account events, the registrar sees everything else.
-- Policies that look at other tables go through SECURITY DEFINER helpers so Postgres never meets a policy loop.

create or replace function my_department() returns uuid
language sql stable security definer set search_path = public as $$
  select department_id from profiles where id = auth.uid()
$$;

create or replace function is_booking_approver(p_booking uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from approval_requests a where a.booking_id = p_booking and auth.uid() in (a.approver_id, a.escalated_to))
$$;

-- ---------- bookings ----------
drop policy bk_read on bookings;
create policy bk_read on bookings for select to authenticated using (
  user_id = auth.uid()
  or is_booking_approver(id)
  or can_review_room(room_id)
  or (kind = 'class' and department_id is not null and department_id = my_department() and has_role('dept_head'))
);

-- ---------- profiles ----------
drop policy prof_read on profiles;
create policy prof_read on profiles for select to authenticated using (
  id = auth.uid()
  or exists (select 1 from bookings b where b.user_id = profiles.id)       -- only bookings the policy above lets me see
  or exists (select 1 from room_photos p where p.user_id = profiles.id)    -- only photos I may review or own
  or (has_role('registrar') and 'dept_head' = any (roles))
);

-- Column-level: no signed-in user can read the email column of profiles (the admin uses admin_users()).
revoke select on profiles from authenticated, anon;
grant select (id, full_name, department_id, roles, active, created_at, email_notifications) on profiles to authenticated;

create or replace function admin_users() returns setof profiles
language plpgsql stable security definer set search_path = public as $$
begin
  if not has_role('admin') then raise exception 'forbidden: admin only'; end if;
  return query select * from profiles order by full_name;
end $$;

-- ---------- audit log ----------
drop policy al_read on audit_log;
create policy al_read on audit_log for select to authenticated using (
  (entity = 'profile' and has_role('admin')) or (entity <> 'profile' and has_role('registrar'))
);

select lock_down_functions();

-- ======== 0008_credentials.sql ========
-- Admin-issued credentials.
--
-- Accounts are created by an admin with a generated TEMPORARY password. Until the person has chosen their own password
-- (profiles.must_change_password = true) the SERVER, not just the screen, refuses them: has_role() and can_book_now() answer
-- "no", and book_room() refuses. The flag is cleared only by the change-password Edge Function (service role) after the
-- person proves they know the temporary password and sets a new one. There is deliberately no function a user can call to
-- clear it themselves.

alter table profiles add column must_change_password boolean not null default false;
-- Everyone may read the flag on rows they can already see (it is not sensitive), so the app can show the right screen.
grant select (must_change_password) on profiles to authenticated;

-- Every role check in the database goes through has_role(), so this one change locks the whole role-gated surface.
create or replace function has_role(r app_role) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select r = any(roles) and active and not must_change_password from profiles where id = auth.uid()), false)
$$;

create or replace function can_book_now() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select roles && array['faculty','dept_head','registrar']::app_role[] and active and not must_change_password
                   from profiles where id = auth.uid()), false)
$$;

-- book_room() is the one booking function (form, NLP, QR walk-in, schedule import). Re-declared with one added refusal.
create or replace function book_room(
  p_room uuid, p_start timestamptz, p_end timestamptz, p_title text,
  p_source booking_source, p_attendees int default null,
  p_kind booking_kind default 'adhoc', p_walk_in boolean default false,
  p_user uuid default null, p_series uuid default null
) returns bookings
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := coalesce(p_user, auth.uid());
  v_me profiles;
  v_room rooms;
  v_dept departments;
  v_status booking_status := 'confirmed';
  v_needs boolean := false;
  v_approver uuid;
  v_deadline timestamptz := now() + interval '24 hours';
  v_row bookings;
  v_first boolean := true;
begin
  -- p_user may only be supplied by trusted server code (service role has no auth.uid()).
  if p_user is not null and auth.uid() is not null and p_user <> auth.uid() then
    raise exception 'forbidden: cannot book for another user';
  end if;
  select * into v_me from profiles where id = v_uid and active;
  if not found then raise exception 'forbidden: no active account'; end if;
  if v_me.must_change_password then raise exception 'forbidden: choose your own password before booking rooms'; end if;
  -- Admin has no booking ability.
  if not (v_me.roles && array['faculty','dept_head','registrar']::app_role[]) then raise exception 'forbidden: this account cannot book rooms'; end if;
  if p_end <= p_start then raise exception 'invalid time range'; end if;
  if p_source <> 'schedule' and not p_walk_in and p_start < now() - interval '5 minutes' then raise exception 'cannot book in the past'; end if;
  if p_walk_in and p_start > now() + interval '1 minute' then raise exception 'walk-ins start now only'; end if;

  select * into v_room from rooms where id = p_room and active;
  if not found then raise exception 'room not found'; end if;
  if v_room.under_maintenance then raise exception 'room under maintenance'; end if;

  -- Class schedules and events are locked; only schedule import may create kind='class'.
  if p_kind = 'class' and p_source <> 'schedule' then raise exception 'forbidden: classes come from schedule import'; end if;
  if p_kind = 'class' and not (has_role('dept_head') or auth.uid() is null) then raise exception 'forbidden: dept head only'; end if;

  -- Ownership rule: another department's room needs the owning head's approval. Shared = instant.
  if v_room.owner_department_id is not null and v_room.owner_department_id is distinct from v_me.department_id then
    select * into v_dept from departments where id = v_room.owner_department_id;
    v_needs := true;
    v_approver := v_dept.head_id;
    if v_approver is null then raise exception 'that room''s department has no head assigned yet, so booking requests cannot be approved'; end if;
    if p_walk_in then
      if p_end > p_start + interval '2 hours' then raise exception 'provisional walk-ins max 2 hours'; end if;
      v_status := 'provisional';
    else
      v_status := 'pending';
    end if;
  end if;

  begin
    insert into bookings(room_id,user_id,department_id,title,kind,source,status,time_range,attendees,
                         needs_approval,approver_id,respond_by,walk_in,series_id,checked_in_at)
    values (p_room,v_uid,v_me.department_id,p_title,p_kind,p_source,v_status,tstzrange(p_start,p_end,'[)'),p_attendees,
            v_needs,v_approver,case when v_needs then v_deadline end,p_walk_in,p_series,
            case when p_walk_in then now() end)
    returning * into v_row;
  exception when exclusion_violation then
    raise exception 'conflict: room is already booked for that time' using errcode = 'P0001';
  end;

  if v_needs then
    v_first := p_series is null or not exists (select 1 from bookings where series_id = p_series and id <> v_row.id);
    insert into approval_requests(booking_id, approver_id, escalated_to, respond_by)
    values (v_row.id, v_approver, v_dept.deputy_id, v_deadline);
    if v_first then   -- one notification per recurring series, not one per date
    perform notify(v_approver, 'approval_request',
      case when p_walk_in then 'Provisional walk-in in your room' else 'New approval request' end,
      v_me.full_name || ' requested ' || v_room.name, jsonb_build_object('booking_id', v_row.id));
    perform notify(v_uid, 'request_sent', 'Request sent', 'Waiting for approval for ' || v_room.name,
      jsonb_build_object('booking_id', v_row.id));
    end if;
  end if;
  perform audit(case when p_walk_in then 'walk_in' else 'booking_created' end, 'booking', v_row.id,
    jsonb_build_object('source', p_source, 'status', v_status));
  return v_row;
end $$;

select lock_down_functions();
