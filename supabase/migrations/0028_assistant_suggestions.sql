-- Store only the signed-in requester's proposed rooms and times.
create table assistant_suggestions (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles on delete cascade,
  created_at timestamptz not null default now(), starts timestamptz not null, ends timestamptz not null,
  rooms uuid[] not null, retimed boolean not null default false, booked_at timestamptz, accepted_room uuid references rooms on delete set null, receipt jsonb
);
create index assistant_suggestions_owner on assistant_suggestions(user_id, created_at);
alter table assistant_suggestions enable row level security;
revoke all on assistant_suggestions from public, anon, authenticated;
grant select on assistant_suggestions to authenticated;
create policy suggestion_owner on assistant_suggestions for select to authenticated using (user_id = auth.uid());
create view assistant_outcomes with (security_invoker=true) as
select id, created_at, booked_at, retimed,
  case when booked_at is not null then 'accepted' when retimed then 'retimed'
       when created_at <= now() - interval '24 hours' then 'abandoned' else 'presented' end as outcome
from assistant_suggestions;
revoke all on assistant_outcomes from public, anon, authenticated;
grant select on assistant_outcomes to authenticated;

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
      (select count(*) from bookings past where past.room_id = r.id and past.user_id = p_uid
        and past.status in ('confirmed','completed') and lower(past.time_range) between now() - interval '90 days' and now()) as personal_uses,
      (select count(*) from assistant_suggestions s where s.user_id = p_uid and s.accepted_room = r.id
        and s.booked_at >= now() - interval '90 days') as accepted_suggestions,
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
    round(100 * (0.35 * f.fit + 0.20 * f.prox + 0.10 * f.lean + 0.15 * f.clean + 0.20 * f.lowutil) + case when f.inst then 5 else 0 end + least(f.personal_uses + f.accepted_suggestions, 4), 1),
    array_remove(array[
      case when p_cap is not null and f.fit >= 0.75 then 'Good size fit' end,
      case when ref_b is not null and f.bid = ref_b then 'Same building' end,
      case when f.dirty is not null and f.clean >= 0.9 then 'Clean record' end,
      case when f.lowutil >= 0.8 then 'Rarely used' end,
      case when f.accepted_suggestions > 0 then 'Previously selected by you' when f.personal_uses > 0 then 'Previously booked by you' end,
      case when f.inst then 'Instant booking' end], null)
  from f;
end $$;

create function assistant_find_rooms(p_start timestamptz, p_end timestamptz, p_capacity int,
  p_equipment text[], p_accessible boolean, p_building uuid, p_room_type text, p_previous uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare result jsonb; suggestion uuid;
begin
  result := find_rooms(p_start,p_end,p_capacity,p_equipment,p_accessible,p_building,p_room_type);
  update assistant_suggestions set retimed = true where id = p_previous and user_id = auth.uid() and booked_at is null
    and (starts, ends) is distinct from (p_start, p_end);
  if jsonb_array_length(result->'results') + jsonb_array_length(result->'alternative_times') > 0 then
    insert into assistant_suggestions(user_id,starts,ends,rooms) values (auth.uid(),p_start,p_end,
      array(select (r->>'room_id')::uuid from jsonb_array_elements(result->'results') r))
    returning id into suggestion;
  end if;
  return result || jsonb_build_object('suggestion_id',suggestion);
end $$;

create function book_suggestion(p_id uuid,p_room uuid,p_start timestamptz,p_end timestamptz,p_title text,
  p_attendees int,p_repeat text,p_until date,p_skip boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s assistant_suggestions; result jsonb; b bookings;
begin
  if not can_book_now() then raise exception 'Booking requires an active account'; end if;
  select * into s from assistant_suggestions where id=p_id and user_id=auth.uid() for update;
  if not found or not (p_room=any(s.rooms)) then raise exception 'Suggestion unavailable'; end if;
  if s.receipt is not null then return s.receipt; end if;
  if p_repeat='none' then
    b := book_room(p_room,p_start,p_end,p_title,'nlp',p_attendees);
    result := jsonb_build_object('status',b.status);
  else
    result := book_recurring(p_room,p_start,p_end,p_title,p_repeat,p_until,p_attendees,p_skip,'nlp');
  end if;
  update assistant_suggestions set booked_at=now(), accepted_room=p_room, receipt=result,
    retimed=retimed or (starts,ends) is distinct from (p_start,p_end) where id=p_id;
  return result;
end $$;

create function my_next_booking() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('room',r.name,'title',b.title,'range',b.time_range::text,'status',b.status)
  from bookings b join rooms r on r.id=b.room_id where b.user_id=auth.uid() and can_book_now()
    and b.status in ('confirmed','pending','provisional') and lower(b.time_range)>=now()
  order by lower(b.time_range),b.id limit 1
$$;
revoke all on function assistant_find_rooms(timestamptz,timestamptz,int,text[],boolean,uuid,text,uuid),
  book_suggestion(uuid,uuid,timestamptz,timestamptz,text,int,text,date,boolean), my_next_booking() from public, anon;
grant execute on function assistant_find_rooms(timestamptz,timestamptz,int,text[],boolean,uuid,text,uuid),
  book_suggestion(uuid,uuid,timestamptz,timestamptz,text,int,text,date,boolean), my_next_booking() to authenticated;
-- Preserve the internal helper classification when applying the standard privilege sweep.
select public.lock_down_functions();
revoke execute on function import_norm(text) from authenticated;
