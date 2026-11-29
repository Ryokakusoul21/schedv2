-- Auto-find ranking, waitlist, recurrence, cancellation, reminders and notification delivery state.

alter table bookings add column reminded_at timestamptz;
alter table approval_requests add column reminded_at timestamptz;
alter table approval_requests drop constraint approval_requests_decision_check;
alter table approval_requests add constraint approval_requests_decision_check check (decision in ('approved','declined','cancelled'));
alter table notifications add column emailed_at timestamptz, add column pushed_at timestamptz;
alter table profiles add column email_notifications boolean not null default true;
create index notifications_outbox_idx on notifications(created_at) where emailed_at is null or pushed_at is null;

create table push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table push_subscriptions enable row level security;
create policy ps_own on push_subscriptions for select to authenticated using (user_id = auth.uid());
create policy ps_del on push_subscriptions for delete to authenticated using (user_id = auth.uid());

create or replace function save_push_subscription(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'forbidden'; end if;
  -- A shared device may switch users, so the endpoint is re-assigned to the current user.
  insert into push_subscriptions(user_id, endpoint, p256dh, auth) values (auth.uid(), p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;

create or replace function set_email_notifications(p_on boolean) returns void
language sql security definer set search_path = public as $$
  update profiles set email_notifications = p_on where id = auth.uid()
$$;

-- Shared guard: who may book.
create or replace function can_book_now() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select roles && array['faculty','dept_head','registrar']::app_role[] and active from profiles where id = auth.uid()), false)
$$;

-- ---------- approvals: one decision covers a whole recurring series ----------
create or replace function decide_booking(p_booking uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_req approval_requests; v_b bookings; v_new text := case when p_approve then 'approved' else 'declined' end; v_n int := 1;
begin
  select * into v_req from approval_requests where booking_id = p_booking and decision is null;
  if not found then raise exception 'no open request'; end if;
  if auth.uid() not in (v_req.approver_id, v_req.escalated_to) or not has_role('dept_head') then
    raise exception 'forbidden: not the approver';
  end if;
  select * into v_b from bookings where id = p_booking;
  with targets as (
    select b.id from bookings b join approval_requests a on a.booking_id = b.id
    where a.decision is null and b.status in ('pending','provisional')
      and (b.id = p_booking or (v_b.series_id is not null and b.series_id = v_b.series_id and auth.uid() in (a.approver_id, a.escalated_to)))),
  upd_req as (
    update approval_requests set decision = v_new, decided_by = auth.uid(), decided_at = now(), note = p_note
    where booking_id in (select id from targets) returning 1)
  update bookings set status = (case when p_approve then 'confirmed' else 'declined' end)::booking_status
  where id in (select id from targets);
  get diagnostics v_n = row_count;
  perform notify(v_b.user_id, v_new,
    case when p_approve then 'Booking approved' else 'Booking declined' end,
    coalesce(p_note, case when v_n > 1 then v_n || ' dates in your recurring booking' end), jsonb_build_object('booking_id', p_booking));
  perform audit('booking_decision', 'booking', p_booking, jsonb_build_object('approved', p_approve, 'count', v_n));
end $$;

-- ---------- cancellation ----------
create or replace function cancel_booking(p_booking uuid, p_series boolean default false) returns int
language plpgsql security definer set search_path = public as $$
declare b bookings; n int;
begin
  select * into b from bookings where id = p_booking;
  if not found or b.user_id <> auth.uid() then raise exception 'forbidden: not your booking'; end if;
  if b.kind = 'class' then raise exception 'forbidden: class reservations are managed by schedule import'; end if;
  with hit as (
    update bookings set status = 'cancelled'
    where user_id = auth.uid() and status in ('confirmed','pending','provisional') and upper(time_range) > now()
      and (id = p_booking or (p_series and b.series_id is not null and series_id = b.series_id and lower(time_range) >= lower(b.time_range)))
    returning id),
  clr as (
    update approval_requests set decision = 'cancelled', decided_at = now(), note = 'Cancelled by requester'
    where decision is null and booking_id in (select id from hit) returning 1)
  select count(*) into n from hit;
  if n = 0 then raise exception 'nothing to cancel'; end if;
  perform audit('booking_cancelled', 'booking', p_booking, jsonb_build_object('count', n));
  return n;
end $$;

-- ---------- waitlist ----------
create or replace function join_waitlist(p_room uuid, p_start timestamptz, p_end timestamptz) returns waitlist
language plpgsql security definer set search_path = public as $$
declare w waitlist;
begin
  if not can_book_now() then raise exception 'forbidden: this account cannot book rooms'; end if;
  if p_end <= p_start or p_end <= now() then raise exception 'invalid time range'; end if;
  if (select count(*) from waitlist where user_id = auth.uid() and upper(time_range) > now()) >= 20 then
    raise exception 'waitlist limit reached (20)';
  end if;
  select * into w from waitlist where user_id = auth.uid() and room_id is not distinct from p_room
    and time_range && tstzrange(p_start, p_end, '[)') and upper(time_range) > now() limit 1;
  if found then return w; end if;
  insert into waitlist(user_id, room_id, time_range) values (auth.uid(), p_room, tstzrange(p_start, p_end, '[)')) returning * into w;
  return w;
end $$;

create or replace function leave_waitlist(p_id uuid) returns void
language sql security definer set search_path = public as $$
  delete from waitlist where id = p_id and user_id = auth.uid()
$$;

-- When a live booking is freed (released, cancelled, declined, taken over), tell matching waiters.
create or replace function bookings_freed() returns trigger
language plpgsql security definer set search_path = public as $$
declare w record; rn text;
begin
  if old.status in ('confirmed','pending','provisional') and new.status in ('released','cancelled','declined') then
    select name into rn from rooms where id = new.room_id;
    for w in select * from waitlist where notified_at is null and upper(time_range) > now() and time_range && new.time_range
                and (room_id = new.room_id or room_id is null) and user_id <> new.user_id loop
      perform notify(w.user_id, 'waitlist', 'A room you wanted is free', rn || ' just opened up',
        jsonb_build_object('room_id', new.room_id, 'start', lower(w.time_range), 'end', upper(w.time_range)));
      update waitlist set notified_at = now() where id = w.id;
    end loop;
  end if;
  return new;
end $$;
create trigger bookings_freed_t after update of status on bookings for each row execute function bookings_freed();

-- release_no_shows no longer notifies the waitlist itself; the trigger above does it for every path.
create or replace function release_no_shows() returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; r record;
begin
  for r in select * from bookings
    where status = 'confirmed' and kind = 'adhoc' and checked_in_at is null
      and lower(time_range) + interval '15 minutes' < now() and upper(time_range) > now() loop
    update bookings set status = 'released' where id = r.id;
    perform notify(r.user_id, 'released', 'Booking released', 'No check-in within 15 minutes', jsonb_build_object('booking_id', r.id));
    perform audit('no_show_release', 'booking', r.id);
    n := n + 1;
  end loop;
  return n;
end $$;

-- When a room goes under maintenance, owners of upcoming bookings are told to re-run the search.
create or replace function room_unavailable() returns trigger
language plpgsql security definer set search_path = public as $$
declare b record;
begin
  for b in select * from bookings where room_id = new.id and status in ('confirmed','pending','provisional') and upper(time_range) > now() loop
    perform notify(b.user_id, 'room_unavailable', 'Your room is no longer available', new.name || ' is under maintenance. Tap to find another room.',
      jsonb_build_object('start', lower(b.time_range), 'end', upper(b.time_range), 'booking_id', b.id));
  end loop;
  return new;
end $$;
create trigger room_unavailable_t after update of under_maintenance on rooms
  for each row when (new.under_maintenance and not old.under_maintenance) execute function room_unavailable();

-- ---------- auto-find: hard filters, then ranking ----------
create or replace function rank_rooms(p_start timestamptz, p_end timestamptz, p_cap int, p_equip text[], p_acc boolean,
                                      p_building uuid, p_building_hard boolean, p_uid uuid)
returns table (room_id uuid, name text, building_id uuid, building text, capacity int, floor int, equipment text[],
               instant boolean, score numeric, reasons text[])
language plpgsql stable security definer set search_path = public as $$
declare my_dept uuid; ref_b uuid; need text[] := coalesce(p_equip, '{}');
begin
  select department_id into my_dept from profiles where id = p_uid;
  ref_b := coalesce(p_building, (select r.building_id from bookings b join rooms r on r.id = b.room_id where b.user_id = p_uid order by b.created_at desc limit 1));
  return query
  with cand as (
    select r.id, r.name as rname, r.building_id as bid, b.name as bname, r.capacity as cap, r.floor as fl, r.equipment as eq, r.owner_department_id as owner,
      coalesce((select sum(extract(epoch from upper(x.time_range) - lower(x.time_range)) / 60) from bookings x
                where x.room_id = r.id and x.status in ('confirmed','completed') and lower(x.time_range) between now() - interval '30 days' and now()), 0) / (720.0 * 30) as util,
      (select count(*) filter (where coalesce(p.human_result, p.ai_result) = 'needs_attention')::numeric / nullif(count(*), 0)
         from room_photos p where p.room_id = r.id and p.taken_at > now() - interval '90 days') as dirty
    from rooms r join buildings b on b.id = r.building_id
    where r.active and b.active and not r.under_maintenance                       -- not under maintenance
      and r.capacity >= coalesce(p_cap, 1)                                         -- capacity
      and r.equipment @> need                                                      -- equipment
      and (not coalesce(p_acc, false) or r.accessible)                             -- accessibility
      and (not p_building_hard or p_building is null or r.building_id = p_building)
      and not exists (select 1 from bookings x where x.room_id = r.id                -- free for the FULL range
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
  select f.id, f.rname, f.bid, f.bname, f.cap, f.fl, f.eq, f.inst,
    round(100 * (0.35 * f.fit + 0.20 * f.prox + 0.10 * f.lean + 0.15 * f.clean + 0.20 * f.lowutil) + case when f.inst then 5 else 0 end, 1),
    array_remove(array[
      case when p_cap is not null and f.fit >= 0.75 then 'Good size fit' end,
      case when ref_b is not null and f.bid = ref_b then 'Same building' end,
      case when f.dirty is not null and f.clean >= 0.9 then 'Clean record' end,
      case when f.lowutil >= 0.8 then 'Rarely used' end,
      case when f.inst then 'Instant booking' end], null)
  from f;
end $$;
revoke all on function rank_rooms(timestamptz, timestamptz, int, text[], boolean, uuid, boolean, uuid) from public, anon, authenticated;

create or replace function find_rooms(p_start timestamptz, p_end timestamptz, p_capacity int default null,
                                      p_equipment text[] default '{}', p_accessible boolean default false, p_building uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  uid uuid := auth.uid(); res jsonb; relaxed boolean := false; alts jsonb := '[]'; top jsonb; n int := 0;
  dur interval := p_end - p_start; shifts int[] := array[30,-30,60,-60,90,-90,120,-120,180,-180,240,-240]; s int; st timestamptz; en timestamptz;
begin
  if not can_book_now() then raise exception 'forbidden: this account cannot book rooms'; end if;
  if p_end <= p_start or dur > interval '12 hours' then raise exception 'invalid time range'; end if;

  select coalesce(jsonb_agg(to_jsonb(q) order by q.score desc, q.name), '[]') into res from (
    select * from rank_rooms(p_start, p_end, p_capacity, p_equipment, p_accessible, p_building, true, uid) order by score desc, name limit 10) q;

  -- Fallback 1: nothing in the preferred building -> look in other buildings.
  if p_building is not null and jsonb_array_length(res) = 0 then
    select coalesce(jsonb_agg(to_jsonb(q) order by q.score desc, q.name), '[]') into res from (
      select * from rank_rooms(p_start, p_end, p_capacity, p_equipment, p_accessible, p_building, false, uid) order by score desc, name limit 10) q;
    relaxed := jsonb_array_length(res) > 0;
  end if;

  -- Fallback 2: nothing at all -> nearest alternative times (same length, school hours, same day).
  if jsonb_array_length(res) = 0 then
    foreach s in array shifts loop
      st := p_start + make_interval(mins => s); en := st + dur;
      continue when st < now()
        or (st at time zone 'Asia/Manila')::time < time '07:00' or (en at time zone 'Asia/Manila')::time > time '19:00'
        or (st at time zone 'Asia/Manila')::date <> (en at time zone 'Asia/Manila')::date;
      select to_jsonb(r) into top from rank_rooms(st, en, p_capacity, p_equipment, p_accessible, p_building, false, uid) r order by r.score desc limit 1;
      if top is not null then
        alts := alts || jsonb_build_object('start', st, 'end', en, 'top_room', top); n := n + 1;
        exit when n >= 3;
      end if;
      top := null;
    end loop;
  end if;
  return jsonb_build_object('results', res, 'relaxed_building', relaxed, 'alternative_times', alts);
end $$;

-- ---------- recurrence ----------
create or replace function book_recurring(p_room uuid, p_start timestamptz, p_end timestamptz, p_title text, p_pattern text,
                                          p_until date, p_attendees int default null, p_skip_conflicts boolean default false)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  series uuid := gen_random_uuid(); step interval; first_d date := (p_start at time zone 'Asia/Manila')::date;
  i int := 0; total int; st timestamptz; en timestamptz; d date; booked int := 0; skipped jsonb := '[]'; first_id uuid; r bookings;
begin
  if not can_book_now() then raise exception 'forbidden: this account cannot book rooms'; end if;
  if p_pattern not in ('daily','weekly') then raise exception 'invalid repeat pattern'; end if;
  step := case p_pattern when 'daily' then interval '1 day' else interval '7 days' end;
  if p_until < first_d or p_until > first_d + 366 then raise exception 'repeat end date must be within a year'; end if;
  total := case p_pattern when 'daily' then (p_until - first_d) + 1 else ((p_until - first_d) / 7) + 1 end;
  if total > 100 then raise exception 'too many dates (max 100)'; end if;

  while i < total loop
    st := p_start + step * i; en := p_end + step * i; d := (st at time zone 'Asia/Manila')::date; i := i + 1;
    if exists (select 1 from academic_calendar where kind = 'holiday' and d between start_date and end_date) then
      skipped := skipped || jsonb_build_object('date', d, 'reason', 'holiday'); continue;
    end if;
    begin
      r := book_room(p_room => p_room, p_start => st, p_end => en, p_title => p_title, p_source => 'form',
                     p_attendees => p_attendees, p_series => series);
      booked := booked + 1; first_id := coalesce(first_id, r.id);
    exception when others then
      -- Without skip_conflicts the whole series fails and nothing is saved.
      if p_skip_conflicts and sqlerrm like 'conflict:%' then
        skipped := skipped || jsonb_build_object('date', d, 'reason', 'conflict');
      else raise; end if;
    end;
  end loop;
  if booked = 0 then raise exception 'conflict: none of the requested dates are available'; end if;
  return jsonb_build_object('series_id', series, 'booked', booked, 'first_booking_id', first_id, 'skipped', skipped);
end $$;

-- ---------- reminders (run on a schedule) ----------
create or replace function send_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; r record;
begin
  for r in select b.id, b.user_id, b.time_range, rm.name as rname from bookings b join rooms rm on rm.id = b.room_id
           where b.status in ('confirmed','provisional') and b.kind = 'adhoc' and b.reminded_at is null and b.checked_in_at is null
             and lower(b.time_range) between now() + interval '10 minutes' and now() + interval '30 minutes' loop
    perform notify(r.user_id, 'reminder', 'Your booking starts soon', r.rname || ' — scan the room QR to check in.', jsonb_build_object('booking_id', r.id));
    update bookings set reminded_at = now() where id = r.id;
    n := n + 1;
  end loop;
  for r in select a.id, a.approver_id, a.booking_id from approval_requests a
           where a.decision is null and a.reminded_at is null and a.respond_by < now() + interval '6 hours' loop
    perform notify(r.approver_id, 'approval_reminder', 'Approval deadline approaching', 'A booking request is waiting for your decision.', jsonb_build_object('booking_id', r.booking_id));
    update approval_requests set reminded_at = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function send_reminders() from public, anon, authenticated;
revoke all on function release_no_shows() from public, anon, authenticated;
revoke all on function escalate_overdue() from public, anon, authenticated;
