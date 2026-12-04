-- Campus structure for the merged Buildings screen: building details, real floors, room status and designation.
--
--   * buildings: code, location, purpose, status, opening hours, photo.
--   * floors: named floors per building (Ground Floor, Second Floor...); a room belongs to a building AND a floor.
--   * rooms: status (available / maintenance / unavailable) and designation (unassigned / shared / department).
--     An UNASSIGNED room is never bookable and never offered in search until the registrar designates it.
--   * utilization is measured against each building's real opening hours (it used a fixed 7 AM-7 PM before).
-- Older columns keep working: rooms.under_maintenance and rooms.floor are kept in step by a trigger, so every existing search,
-- booking and dashboard function sees an unassigned / unavailable / maintenance room as "not open for booking".

-- ===================== buildings =====================
alter table buildings
  add column code text,
  add column location text not null default '',
  add column purpose text not null default 'academic' check (purpose in ('academic', 'administrative', 'science_technology', 'support', 'other')),
  add column status text not null default 'operational' check (status in ('operational', 'limited', 'closed')),
  add column opens_at time not null default '07:00',
  add column closes_at time not null default '19:00',
  add column photo_path text,
  add constraint buildings_hours_ok check (closes_at > opens_at);

-- A short unique code from the name ("Main Building" -> MAIN), used when none is given.
create or replace function _building_code(p_name text, p_self uuid) returns text
language plpgsql as $$
declare base text := upper(left(regexp_replace(coalesce(p_name, ''), '[^A-Za-z0-9]', '', 'g'), 4)); cand text; n int := 1;
begin
  if base = '' then base := 'B'; end if;
  cand := base;
  while exists (select 1 from buildings where code = cand and id is distinct from p_self) loop n := n + 1; cand := left(base, 3) || n::text; end loop;
  return cand;
end $$;

do $$ declare b record; begin
  for b in select id, name from buildings where code is null order by name loop
    update buildings set code = _building_code(b.name, b.id) where id = b.id;
  end loop;
end $$;

alter table buildings alter column code set not null;
alter table buildings add constraint buildings_code_ok check (code = upper(code) and code ~ '^[A-Z0-9-]{1,12}$');
alter table buildings add constraint buildings_code_uq unique (code);

create or replace function buildings_defaults() returns trigger language plpgsql as $$
begin
  if new.code is null or trim(new.code) = '' then new.code := _building_code(new.name, new.id); end if;
  return new;
end $$;
create trigger buildings_defaults_t before insert on buildings for each row execute function buildings_defaults();

-- ===================== floors =====================
create or replace function _floor_name(p_level int) returns text language sql immutable as $$
  select case p_level
    when 1 then 'Ground Floor' when 2 then 'Second Floor' when 3 then 'Third Floor' when 4 then 'Fourth Floor' when 5 then 'Fifth Floor'
    when 6 then 'Sixth Floor' when 7 then 'Seventh Floor' when 8 then 'Eighth Floor' when 9 then 'Ninth Floor' when 10 then 'Tenth Floor'
    when 0 then 'Basement' else case when p_level < 0 then 'Basement ' || (1 - p_level) else 'Floor ' || p_level end end
$$;

create table floors (
  id uuid primary key default gen_random_uuid(),
  building_id uuid not null references buildings(id) on delete cascade,
  level int not null check (level between -3 and 50),
  name text not null check (length(trim(name)) between 1 and 60),
  unique (building_id, level),
  unique (building_id, name)
);
alter table floors enable row level security;
create policy floors_read on floors for select to authenticated using (true);
create policy floors_registrar on floors for all to authenticated using (has_role('registrar')) with check (has_role('registrar'));

insert into floors (building_id, level, name) select distinct building_id, floor, _floor_name(floor) from rooms;

-- ===================== rooms =====================
alter table rooms
  add column floor_id uuid references floors(id) on delete restrict,   -- a floor with rooms cannot be deleted
  add column status text not null default 'available' check (status in ('available', 'maintenance', 'unavailable')),
  add column designation text check (designation in ('unassigned', 'shared', 'department'));

-- Existing rooms keep exactly the behaviour they had: owned rooms stay department rooms, the rest stay Shared.
update rooms set designation = case when owner_department_id is not null then 'department' else 'shared' end,
                 status = case when under_maintenance then 'maintenance' else 'available' end;
update rooms r set floor_id = f.id from floors f where f.building_id = r.building_id and f.level = r.floor;
alter table rooms alter column designation set not null;
alter table rooms add constraint rooms_designation_owner check ((designation = 'department') = (owner_department_id is not null));

create or replace function rooms_sync() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare f floors; cand text;
begin
  -- Designation: a room created without one is UNASSIGNED (not bookable) unless it already names an owning department.
  if new.designation is null then
    new.designation := case when new.owner_department_id is not null then 'department' else 'unassigned' end;
  end if;

  -- status <-> under_maintenance, in both directions, so code that sets either one keeps working.
  if tg_op = 'INSERT' then
    if new.under_maintenance and new.status = 'available' then new.status := 'maintenance'; end if;
  elsif new.under_maintenance is distinct from old.under_maintenance and new.status is not distinct from old.status then
    new.status := case when new.under_maintenance then 'maintenance' else 'available' end;
  end if;
  -- Everything that searches or books already filters on under_maintenance, so "not open for booking" is expressed there.
  new.under_maintenance := (new.status <> 'available') or (new.designation = 'unassigned');

  -- Floor: floor_id is authoritative and must belong to the room's building; rooms.floor (the level) follows it.
  if new.floor_id is null then
    select * into f from floors where building_id = new.building_id and level = new.floor;
    if not found then insert into floors(building_id, level, name) values (new.building_id, new.floor, _floor_name(new.floor)) returning * into f; end if;
    new.floor_id := f.id;
  else
    select * into f from floors where id = new.floor_id;
    if f.building_id is distinct from new.building_id then raise exception 'that floor belongs to a different building'; end if;
    new.floor := f.level;
  end if;

  -- The typed fallback code is generated (unambiguous characters, unique) when not supplied.
  if new.short_code is null or new.short_code = '' then
    loop
      cand := (select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + (get_byte(gen_random_bytes(1), 0) % 32), 1), '') from generate_series(1, 5));
      exit when not exists (select 1 from rooms where short_code = cand);
    end loop;
    new.short_code := cand;
  end if;
  return new;
end $$;
create trigger rooms_sync_t before insert or update on rooms for each row execute function rooms_sync();

-- The "no longer available" notice must fire when the status column changes too (the old trigger listened to under_maintenance only).
drop trigger if exists room_unavailable_t on rooms;
create or replace function room_unavailable() returns trigger
language plpgsql security definer set search_path = public as $$
declare b record;
begin
  for b in select * from bookings where room_id = new.id and status in ('confirmed', 'pending', 'provisional') and upper(time_range) > now() loop
    perform notify(b.user_id, 'room_unavailable', 'Your room is no longer available', new.name || ' is not available any more. Tap to find another room.',
      jsonb_build_object('start', lower(b.time_range), 'end', upper(b.time_range), 'booking_id', b.id));
  end loop;
  return new;
end $$;
create trigger room_unavailable_t after update on rooms
  for each row when (new.under_maintenance and not old.under_maintenance) execute function room_unavailable();

-- ===================== booking refuses rooms that are not open =====================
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
  if v_room.designation = 'unassigned' then raise exception 'this room has no department designation yet, so it cannot be booked'; end if;
  if v_room.status = 'maintenance' then raise exception 'room under maintenance'; end if;
  if v_room.status = 'unavailable' then raise exception 'room is currently unavailable'; end if;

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

-- ===================== utilization against real opening hours =====================
create or replace function util_pct(p_rooms uuid[], p_days int default 30) returns int
language sql stable security definer set search_path = public as $$
  with cap as (
    select coalesce(sum(extract(epoch from (b.closes_at - b.opens_at)) / 60), 0) as per_day
    from rooms r join buildings b on b.id = r.building_id where r.id = any (p_rooms))
  select case when (select per_day from cap) = 0 then 0 else
    least(100, round(100.0 * coalesce((
      select sum(extract(epoch from upper(time_range) - lower(time_range)) / 60) from bookings
      where room_id = any (p_rooms) and status in ('confirmed','completed') and lower(time_range) >= now() - make_interval(days => p_days)
        and lower(time_range) <= now()), 0) / ((select per_day from cap) * p_days)))::int end
$$;

create or replace function util_by_dow(p_rooms uuid[]) returns jsonb
language sql stable security definer set search_path = public as $$
  with cap as (
    select coalesce(sum(extract(epoch from (b.closes_at - b.opens_at)) / 60), 0) as per_day
    from rooms r join buildings b on b.id = r.building_id where r.id = any (p_rooms)),
  days as (
    select d::date as d from generate_series((now() at time zone 'Asia/Manila')::date - 29, (now() at time zone 'Asia/Manila')::date, interval '1 day') d),
  per_day as (
    select (lower(time_range) at time zone 'Asia/Manila')::date as d, sum(extract(epoch from upper(time_range) - lower(time_range)) / 60) as m
    from bookings where room_id = any (p_rooms) and status in ('confirmed','completed') and lower(time_range) >= now() - interval '30 days' and lower(time_range) <= now()
    group by 1),
  by_dow as (
    select extract(dow from days.d)::int as dow, count(*) as n, coalesce(sum(per_day.m), 0) as m
    from days left join per_day using (d) group by 1)
  select jsonb_agg(case when (select per_day from cap) = 0 then 0
    else least(100, round(100.0 * coalesce(b.m, 0) / ((select per_day from cap) * b.n)))::int end order by g.dow)
  from generate_series(0, 6) g(dow) left join by_dow b on b.dow = g.dow
$$;

-- Registrar: utilization of every active room, for the room cards.
create or replace function room_utilization() returns table (room_id uuid, pct int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not has_role('registrar') then raise exception 'forbidden: registrar only'; end if;
  return query select r.id, util_pct(array[r.id]) from rooms r where r.active;
end $$;

-- ===================== building photos (Supabase storage; skipped where the storage schema does not exist) =====================
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    execute $q$ insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
      values ('building-photos', 'building-photos', false, 5242880, array['image/jpeg']) on conflict (id) do nothing $q$;
    execute $q$ create policy rw_bphoto_read on storage.objects for select to authenticated using (bucket_id = 'building-photos') $q$;
    execute $q$ create policy rw_bphoto_write on storage.objects for insert to authenticated with check (bucket_id = 'building-photos' and public.has_role('registrar')) $q$;
    execute $q$ create policy rw_bphoto_update on storage.objects for update to authenticated using (bucket_id = 'building-photos' and public.has_role('registrar')) $q$;
    execute $q$ create policy rw_bphoto_delete on storage.objects for delete to authenticated using (bucket_id = 'building-photos' and public.has_role('registrar')) $q$;
  end if;
end $$;

-- Registrar's room timetable: ONLY when the room is busy and what kind of booking it is. No names, no titles, so the
-- privacy rules hold (the registrar sees booking details only for Shared rooms, through the normal tables).
create or replace function room_busy_blocks(p_room uuid, p_from timestamptz, p_to timestamptz)
returns table (starts timestamptz, ends timestamptz, kind booking_kind, status booking_status)
language plpgsql stable security definer set search_path = public as $$
begin
  if not has_role('registrar') then raise exception 'forbidden: registrar only'; end if;
  if p_to <= p_from or p_to - p_from > interval '35 days' then raise exception 'invalid range'; end if;
  return query
    select lower(b.time_range), upper(b.time_range), b.kind, b.status from bookings b
    where b.room_id = p_room and b.status in ('confirmed', 'pending', 'provisional') and b.time_range && tstzrange(p_from, p_to, '[)')
    order by 1;
end $$;

-- The lock-down helper from 0006, with this migration's two internal helpers added to its "system-only" list.
-- (The list in the LATEST migration that defines lock_down_functions() is the current one.)
create or replace function lock_down_functions() returns void
language plpgsql as $$
declare
  f record;
  -- Callable only by the system. Trigger functions are added automatically below.
  internal text[] := array[
    'notify', 'audit', 'util_pct', 'util_by_dow', 'no_show_pct',
    'qr_token', 'rank_rooms', 'walk_in', 'record_photo', 'ai_check_and_log', 'schedule_analyze',
    'send_reminders', 'send_photo_reminders', 'release_no_shows', 'escalate_overdue',
    'photo_recipients', '_head_dept', '_safe_time', '_safe_int', '_safe_uuid', 'lock_down_functions',
    '_building_code', '_floor_name', 'import_norm', 'revoke_user_sessions'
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
