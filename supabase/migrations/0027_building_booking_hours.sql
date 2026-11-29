-- All room reservations and search candidates use the operating day in Asia/Manila.
-- These replacements keep the three existing signatures and their reviewed execute grants.
create or replace function book_room(
  p_room uuid, p_start timestamptz, p_end timestamptz, p_title text,
  p_source booking_source, p_attendees int default null,
  p_kind booking_kind default 'adhoc', p_walk_in boolean default false,
  p_user uuid default null, p_series uuid default null
) returns bookings
language plpgsql security definer set search_path = public as $$
declare
  local_start timestamp := p_start at time zone 'Asia/Manila';
  local_end timestamp := p_end at time zone 'Asia/Manila';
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
  if p_start is null or p_end is null or not isfinite(p_start) or not isfinite(p_end) or p_end <= p_start then raise exception 'invalid time range'; end if;
  if p_source <> 'schedule' and not p_walk_in and p_start < now() - interval '5 minutes' then raise exception 'cannot book in the past'; end if;
  if p_walk_in and p_start > now() + interval '1 minute' then raise exception 'walk-ins start now only'; end if;

  select * into v_room from rooms where id = p_room and active for share;
  if not found then raise exception 'room not found'; end if;
  if v_room.designation = 'unassigned' then raise exception 'this room has no department designation yet, so it cannot be booked'; end if;
  if v_room.status = 'maintenance' then raise exception 'room under maintenance'; end if;
  if v_room.status = 'unavailable' then raise exception 'room is currently unavailable'; end if;

  -- Hold the room and its building schedule stable until the reservation commits.
  if not exists (
    select 1 from buildings where id = v_room.building_id
      and local_start >= local_start::date + opens_at
      and local_end <= local_start::date + closes_at
    for share
  ) then raise exception 'This booking falls outside the building opening hours.'; end if;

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

create or replace function rank_rooms(p_start timestamptz, p_end timestamptz, p_cap int, p_equip text[], p_acc boolean,
                                      p_building uuid, p_building_hard boolean, p_room_type text, p_uid uuid)
returns table (room_id uuid, name text, building_id uuid, building text, capacity int, floor int, equipment text[], room_type text,
               instant boolean, score numeric, reasons text[])
language plpgsql stable security definer set search_path = public as $$
declare my_dept uuid; ref_b uuid; need text[] := coalesce(p_equip, '{}');
  local_start timestamp := p_start at time zone 'Asia/Manila';
  local_end timestamp := p_end at time zone 'Asia/Manila';
begin
  select department_id into my_dept from profiles where id = p_uid;
  ref_b := coalesce(p_building, (select r.building_id from bookings b join rooms r on r.id = b.room_id where b.user_id = p_uid order by b.created_at desc limit 1));
  return query
  with cand as (
    select r.id, r.name as rname, r.building_id as bid, b.name as bname, r.capacity as cap, r.floor as fl, r.equipment as eq, r.room_type as rt, r.owner_department_id as owner,
      coalesce((select sum(extract(epoch from upper(x.time_range) - lower(x.time_range)) / 60) from bookings x
                where x.room_id = r.id and x.status in ('confirmed','completed') and lower(x.time_range) between now() - interval '30 days' and now()), 0) / (720.0 * 30) as util,
      (select count(*) filter (where coalesce(p.human_result, p.ai_result) = 'needs_attention')::numeric / nullif(count(*), 0)
         from room_photos p where p.room_id = r.id and p.taken_at > now() - interval '90 days') as dirty
    from rooms r join buildings b on b.id = r.building_id
    where r.active and b.active and not r.under_maintenance
      and local_start >= local_start::date + b.opens_at
      and local_end <= local_start::date + b.closes_at
      and r.capacity >= coalesce(p_cap, 1)
      and r.equipment @> need
      and (not coalesce(p_acc, false) or r.accessible)
      and (p_room_type is null or r.room_type = p_room_type)
      and (not p_building_hard or p_building is null or r.building_id = p_building)
      and not exists (select 1 from bookings x where x.room_id = r.id
                      and x.status in ('confirmed','pending','provisional') and x.time_range && tstzrange(p_start, p_end, '[)'))),
  f as (
    select c.*,
      case when p_cap is null then 0.5 else least(1, p_cap::numeric / c.cap) end as fit,
      case when ref_b is null then 0.5 when c.bid = ref_b then 1 else 0.3 end as prox,
      1 - least(1, greatest(0, cardinality(c.eq) - cardinality(need))::numeric / 5) as lean,
      1 - coalesce(c.dirty, 0) as clean,
      1 - least(1, c.util) as lowutil,
      (c.owner is null or c.owner is not distinct from my_dept) as inst
    from cand c)
  select f.id, f.rname, f.bid, f.bname, f.cap, f.fl, f.eq, f.rt, f.inst,
    round(100 * (0.35 * f.fit + 0.20 * f.prox + 0.10 * f.lean + 0.15 * f.clean + 0.20 * f.lowutil) + case when f.inst then 5 else 0 end, 1),
    array_remove(array[
      case when p_cap is not null and f.fit >= 0.75 then 'Good size fit' end,
      case when ref_b is not null and f.bid = ref_b then 'Same building' end,
      case when f.dirty is not null and f.clean >= 0.9 then 'Clean record' end,
      case when f.lowutil >= 0.8 then 'Rarely used' end,
      case when f.inst then 'Instant booking' end], null)
  from f;
end $$;

create or replace function find_rooms(p_start timestamptz, p_end timestamptz, p_capacity int default null,
                                      p_equipment text[] default '{}', p_accessible boolean default false, p_building uuid default null,
                                      p_room_type text default null)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  uid uuid := auth.uid(); res jsonb; relaxed boolean := false; alts jsonb := '[]'; top jsonb; n int := 0;
  dur interval; shifts int[] := array[30,-30,60,-60,90,-90,120,-120,180,-180,240,-240]; s int; st timestamptz; en timestamptz;
begin
  if not can_book_now() then raise exception 'forbidden: this account cannot book rooms'; end if;
  if p_start is null or p_end is null or not isfinite(p_start) or not isfinite(p_end)
     or p_end <= p_start or p_end > p_start + interval '12 hours' then raise exception 'invalid time range'; end if;
  dur := p_end - p_start;

  select coalesce(jsonb_agg(to_jsonb(q) order by q.score desc, q.name), '[]') into res from (
    select * from rank_rooms(p_start, p_end, p_capacity, p_equipment, p_accessible, p_building, true, p_room_type, uid) order by score desc, name limit 10) q;

  if p_building is not null and jsonb_array_length(res) = 0 then
    select coalesce(jsonb_agg(to_jsonb(q) order by q.score desc, q.name), '[]') into res from (
      select * from rank_rooms(p_start, p_end, p_capacity, p_equipment, p_accessible, p_building, false, p_room_type, uid) order by score desc, name limit 10) q;
    relaxed := jsonb_array_length(res) > 0;
  end if;

  if jsonb_array_length(res) = 0 then
    foreach s in array shifts loop
      st := p_start + make_interval(mins => s); en := st + dur;
      continue when st < now();  -- rank_rooms checks the full interval against each building.
      select to_jsonb(r) into top from rank_rooms(st, en, p_capacity, p_equipment, p_accessible, p_building, false, p_room_type, uid) r order by r.score desc limit 1;
      if top is not null then
        alts := alts || jsonb_build_object('start', st, 'end', en, 'top_room', top); n := n + 1;
        exit when n >= 3;
      end if;
      top := null;
    end loop;
  end if;
  return jsonb_build_object('results', res, 'relaxed_building', relaxed, 'alternative_times', alts);
end $$;
