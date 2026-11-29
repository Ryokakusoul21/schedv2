-- Canonical campus names for existing records, imports and future edits.
alter table public.buildings drop constraint buildings_campus_check;
alter table public.venue_bookings drop constraint venue_bookings_campus_check;

create or replace function public.assign_building_campus() returns trigger
language plpgsql set search_path = public as $$
begin
  if upper(trim(new.code)) = 'ANX' or trim(new.name) ~* '^Annex( B)?$' then
    new.campus := 'Annex B';
  elsif upper(trim(new.code)) in ('A','B','C','D') or trim(new.name) ~* '^Building [A-D]$' then
    new.campus := 'Granby Main';
  elsif new.campus = 'Annex' then
    new.campus := 'Annex B';
  end if;
  return new;
end;
$$;

drop trigger assign_building_campus on public.buildings;
create trigger assign_building_campus before insert or update of name, code, campus on public.buildings
  for each row execute function public.assign_building_campus();

-- Run the same assignment rule over the existing inventory.
update public.buildings set campus = campus
  where upper(trim(code)) in ('A','B','C','D','ANX')
     or trim(name) ~* '^(Building [A-D]|Annex( B)?)$' or campus = 'Annex';
update public.venue_bookings set campus = 'Annex B' where campus = 'Annex';
alter table public.buildings add constraint buildings_campus_check check (campus in ('Granby Main','Annex B'));
alter table public.venue_bookings add constraint venue_bookings_campus_check check (campus in ('Granby Main','Annex B'));

-- Keep the existing RPC signatures and grants. Only faculty and department heads can reserve.

create or replace function can_book_now() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select roles && array['faculty','dept_head']::app_role[] and active and not must_change_password
                   from profiles where id = auth.uid()), false)
$$;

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
  if not (v_me.roles && array['faculty','dept_head']::app_role[]) then raise exception 'forbidden: this account cannot book rooms'; end if;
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

create or replace function room_scan(p_code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  r rooms; b buildings; cur bookings; nxt timestamptz; st text; me profiles; own uuid; mins int;
begin
  select * into r from rooms where (code = upper(p_code) or short_code = upper(p_code)) and active;
  if not found then return null; end if;
  select * into b from buildings where id = r.building_id;
  select * into me from profiles where id = auth.uid() and active;

  select * into cur from bookings
   where room_id = r.id and status in ('confirmed','pending','provisional') and time_range @> now() limit 1;
  select min(lower(time_range)) into nxt from bookings
   where room_id = r.id and status in ('confirmed','pending','provisional') and lower(time_range) > now();
  select id into own from bookings
   where room_id = r.id and user_id = auth.uid() and status in ('confirmed','provisional')
     and lower(time_range) - interval '10 minutes' <= now() and upper(time_range) > now() limit 1;

  st := case
    when r.under_maintenance then 'unavailable'
    when cur.id is not null and cur.kind = 'adhoc' and cur.status = 'confirmed' and cur.checked_in_at is null
         and lower(cur.time_range) + interval '15 minutes' <= now() then 'takeover'
    when cur.id is not null then 'in_use'
    when nxt is not null and nxt <= now() + interval '30 minutes' then 'class_soon'
    else 'free' end;
  mins := case when nxt is null then 120 else greatest(0, floor(extract(epoch from nxt - now()) / 60)::int) end;

  return jsonb_build_object(
    'room', jsonb_build_object('id', r.id, 'code', r.code, 'name', r.name, 'building', b.name, 'capacity', r.capacity),
    'status', st,
    'free_minutes', case when st in ('free','class_soon') then least(mins, 120)
                         when st = 'takeover' then least(coalesce(floor(extract(epoch from (select min(lower(time_range)) from bookings x where x.room_id = r.id and x.id <> cur.id and x.status in ('confirmed','pending','provisional') and lower(x.time_range) > now()) - now()) / 60)::int, 120), 120)
                         else 0 end,
    'busy_until', case when cur.id is not null then upper(cur.time_range) end,
    'needs_approval', r.owner_department_id is not null and r.owner_department_id is distinct from me.department_id,
    'can_book', can_book_now(),
    'own_booking_id', own);
end $$;

create or replace function walk_in(p_user uuid, p_code text, p_token text, p_minutes int default 60)
returns bookings
language plpgsql security definer set search_path = public, extensions as $$
declare
  r rooms; me profiles; cur bookings; nxt timestamptz; cap int; v bookings; own uuid;
begin
  -- Two exclusive paths: a signed token must match the room's URL code; with no token only the typed short code is accepted.
  -- (Presence is verified by the Edge Function in both cases.)
  if p_token is not null then
    select * into r from rooms where code = upper(p_code) and active;
    if not found or p_token <> qr_token(r.code) then raise exception 'forbidden: invalid or revoked QR code'; end if;
  else
    select * into r from rooms where short_code = upper(p_code) and active;
    if not found then raise exception 'forbidden: invalid or revoked QR code'; end if;
  end if;
  select * into me from profiles where id = p_user and active;
  if not found or not (me.roles && array['faculty','dept_head']::app_role[]) then
    raise exception 'forbidden: only faculty can book walk-ins';
  end if;

  -- Scanning your own booking is a check-in, not a new booking.
  select id into own from bookings
   where room_id = r.id and user_id = p_user and status in ('confirmed','provisional')
     and lower(time_range) - interval '10 minutes' <= now() and upper(time_range) > now() limit 1;
  if own is not null then
    update bookings set checked_in_at = coalesce(checked_in_at, now()) where id = own returning * into v;
    perform audit('qr_check_in', 'booking', own);
    return v;
  end if;

  -- Take over an unused booking (past the 15-minute grace, never checked in).
  select * into cur from bookings
   where room_id = r.id and status = 'confirmed' and kind = 'adhoc' and checked_in_at is null
     and time_range @> now() and lower(time_range) + interval '15 minutes' <= now() limit 1;
  if cur.id is not null then
    update bookings set status = 'released' where id = cur.id;
    perform notify(cur.user_id, 'takeover', 'Your unused booking was taken over', r.name, jsonb_build_object('booking_id', cur.id));
    perform audit('takeover', 'booking', cur.id, jsonb_build_object('by', p_user));
  end if;

  -- Cap by the next scheduled booking.
  select min(lower(time_range)) into nxt from bookings
   where room_id = r.id and status in ('confirmed','pending','provisional') and lower(time_range) > now();
  cap := least(greatest(p_minutes, 1), 120);
  if nxt is not null then cap := least(cap, floor(extract(epoch from nxt - now()) / 60)::int); end if;
  if cap < 5 then raise exception 'conflict: less than 5 minutes free before the next booking'; end if;

  return book_room(r.id, now(), now() + make_interval(mins => cap), 'Walk-in', 'qr', null, 'adhoc', true, p_user);
end $$;
