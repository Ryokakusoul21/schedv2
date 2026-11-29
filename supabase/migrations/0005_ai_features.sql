-- AI features: room types, usage limits, schedule import, cleanliness photos.
-- The AI never writes to the database. Edge Functions call these functions with the user's own identity
-- (or, for record_photo only, the service role after the server has validated everything).

alter table rooms add column room_type text not null default 'classroom'
  check (room_type in ('classroom','lecture_hall','laboratory','computer_lab','conference_room','auditorium','other'));

-- ---------- AI usage / rate limiting ----------
create table ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references profiles(id) on delete cascade,
  kind text not null,
  created_at timestamptz not null default now()
);
create index ai_usage_user_idx on ai_usage(user_id, kind, created_at desc);
alter table ai_usage enable row level security;   -- no policies: service role only

create or replace function ai_check_and_log(p_user uuid, p_kind text, p_per_min int, p_per_day int) returns boolean
language plpgsql security definer set search_path = public as $$
declare a int; b int;
begin
  select count(*) filter (where created_at > now() - interval '1 minute'), count(*) into a, b
  from ai_usage where user_id = p_user and kind = p_kind and created_at > now() - interval '1 day';
  if a >= p_per_min or b >= p_per_day then return false; end if;
  insert into ai_usage(user_id, kind) values (p_user, p_kind);
  delete from ai_usage where created_at < now() - interval '3 days';
  return true;
end $$;
revoke all on function ai_check_and_log(uuid, text, int, int) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function ai_check_and_log(uuid, text, int, int) to service_role;
  end if;
end $$;

-- ---------- find_rooms / rank_rooms with room type ----------
drop function if exists find_rooms(timestamptz, timestamptz, int, text[], boolean, uuid);
drop function if exists rank_rooms(timestamptz, timestamptz, int, text[], boolean, uuid, boolean, uuid);

create or replace function rank_rooms(p_start timestamptz, p_end timestamptz, p_cap int, p_equip text[], p_acc boolean,
                                      p_building uuid, p_building_hard boolean, p_room_type text, p_uid uuid)
returns table (room_id uuid, name text, building_id uuid, building text, capacity int, floor int, equipment text[], room_type text,
               instant boolean, score numeric, reasons text[])
language plpgsql stable security definer set search_path = public as $$
declare my_dept uuid; ref_b uuid; need text[] := coalesce(p_equip, '{}');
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
revoke all on function rank_rooms(timestamptz, timestamptz, int, text[], boolean, uuid, boolean, text, uuid) from public, anon, authenticated;

create or replace function find_rooms(p_start timestamptz, p_end timestamptz, p_capacity int default null,
                                      p_equipment text[] default '{}', p_accessible boolean default false, p_building uuid default null,
                                      p_room_type text default null)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  uid uuid := auth.uid(); res jsonb; relaxed boolean := false; alts jsonb := '[]'; top jsonb; n int := 0;
  dur interval := p_end - p_start; shifts int[] := array[30,-30,60,-60,90,-90,120,-120,180,-180,240,-240]; s int; st timestamptz; en timestamptz;
begin
  if not can_book_now() then raise exception 'forbidden: this account cannot book rooms'; end if;
  if p_end <= p_start or dur > interval '12 hours' then raise exception 'invalid time range'; end if;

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
      continue when st < now()
        or (st at time zone 'Asia/Manila')::time < time '07:00' or (en at time zone 'Asia/Manila')::time > time '19:00'
        or (st at time zone 'Asia/Manila')::date <> (en at time zone 'Asia/Manila')::date;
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

-- ---------- book_recurring: record which path created the series (form / nlp) ----------
drop function if exists book_recurring(uuid, timestamptz, timestamptz, text, text, date, int, boolean);
create or replace function book_recurring(p_room uuid, p_start timestamptz, p_end timestamptz, p_title text, p_pattern text,
                                          p_until date, p_attendees int default null, p_skip_conflicts boolean default false,
                                          p_source booking_source default 'form')
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  series uuid := gen_random_uuid(); step interval; first_d date := (p_start at time zone 'Asia/Manila')::date;
  i int := 0; total int; st timestamptz; en timestamptz; d date; booked int := 0; skipped jsonb := '[]'; first_id uuid; r bookings;
begin
  if not can_book_now() then raise exception 'forbidden: this account cannot book rooms'; end if;
  if p_source not in ('form','nlp') then raise exception 'invalid source'; end if;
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
      r := book_room(p_room => p_room, p_start => st, p_end => en, p_title => p_title, p_source => p_source,
                     p_attendees => p_attendees, p_series => series);
      booked := booked + 1; first_id := coalesce(first_id, r.id);
    exception when others then
      if p_skip_conflicts and sqlerrm like 'conflict:%' then
        skipped := skipped || jsonb_build_object('date', d, 'reason', 'conflict');
      else raise; end if;
    end;
  end loop;
  if booked = 0 then raise exception 'conflict: none of the requested dates are available'; end if;
  return jsonb_build_object('series_id', series, 'booked', booked, 'first_booking_id', first_id, 'skipped', skipped);
end $$;

-- =====================================================================================
-- SCHEDULE IMPORT  (Upload -> parse -> preview -> head confirms -> conflict check -> reservations)
-- =====================================================================================
alter table schedule_imports add column semester_id uuid references academic_calendar(id);
alter table schedule_imports add column result jsonb;

create or replace function _safe_time(t text) returns time language plpgsql immutable as $$
begin return t::time; exception when others then return null; end $$;
create or replace function _safe_int(t text) returns int language plpgsql immutable as $$
begin return t::int; exception when others then return null; end $$;
create or replace function _safe_uuid(t text) returns uuid language plpgsql immutable as $$
begin return t::uuid; exception when others then return null; end $$;

-- Pure analysis of staged rows. Never writes. Returns one object per row.
create or replace function schedule_analyze(p_dept uuid, p_semester uuid, p_rows jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  sem academic_calendar; today date := (now() at time zone 'Asia/Manila')::date; w_start date;
  out jsonb := '[]'; r record; errs text[]; v_day int; v_start time; v_end time; v_room rooms; inst boolean; ovl text;
  occ int; disp int; conf int; skipc int; d date; rng tstzrange; n_other int; n_adhoc int;
begin
  select * into sem from academic_calendar where id = p_semester and kind = 'semester';
  if not found then raise exception 'choose a semester from the academic calendar'; end if;
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'rows must be a list'; end if;
  if jsonb_array_length(p_rows) = 0 then raise exception 'add at least one class'; end if;
  if jsonb_array_length(p_rows) > 300 then raise exception 'too many rows (max 300)'; end if;
  w_start := greatest(sem.start_date, today);

  for r in select t.j, t.n from jsonb_array_elements(p_rows) with ordinality as t(j, n) loop
    errs := '{}'; occ := 0; disp := 0; conf := 0; skipc := 0; v_room := null; inst := true;
    if coalesce(trim(r.j->>'subject'), '') = '' then errs := errs || 'Subject is required'::text;
    elsif length(r.j->>'subject') > 120 then errs := errs || 'Subject is too long (max 120)'::text; end if;
    v_day := _safe_int(r.j->>'day');
    if v_day is null or v_day not between 0 and 6 then errs := errs || 'Day must be Sunday to Saturday'::text; end if;
    v_start := _safe_time(r.j->>'start'); v_end := _safe_time(r.j->>'end');
    if v_start is null or v_end is null then errs := errs || 'Enter times as HH:MM'::text;
    elsif v_end <= v_start then errs := errs || 'End must be after start'::text;
    elsif v_start < time '06:00' or v_end > time '22:00' then errs := errs || 'Classes run between 6:00 AM and 10:00 PM'::text; end if;
    select * into v_room from rooms where id = _safe_uuid(r.j->>'room_id');
    if v_room.id is null then errs := errs || 'Choose a room'::text;
    elsif not v_room.active then errs := errs || 'That room is no longer active'::text;
    elsif v_room.under_maintenance then errs := errs || 'That room is under maintenance'::text; end if;

    if v_day is not null and v_start is not null and v_end is not null and v_end > v_start and v_room.id is not null then
      select string_agg(o.n::text, ', ' order by o.n) into ovl from jsonb_array_elements(p_rows) with ordinality as o(j, n)
       where o.n <> r.n and _safe_uuid(o.j->>'room_id') = v_room.id and _safe_int(o.j->>'day') = v_day
         and _safe_time(o.j->>'start') < v_end and _safe_time(o.j->>'end') > v_start;
      if ovl is not null then errs := errs || ('Overlaps row ' || ovl || ' in the same room'); end if;
    end if;

    if cardinality(errs) = 0 then
      inst := v_room.owner_department_id is null or v_room.owner_department_id = p_dept;
      if not inst and (select head_id from departments where id = v_room.owner_department_id) is null then
        errs := errs || 'The department that owns this room has no head to approve requests'::text;
      end if;
      for d in select g::date from generate_series(w_start, sem.end_date, interval '1 day') g where extract(dow from g)::int = v_day and cardinality(errs) = 0 loop
        if exists (select 1 from academic_calendar c where c.kind in ('holiday','exam_week') and d between c.start_date and c.end_date) then
          skipc := skipc + 1; continue;
        end if;
        rng := tstzrange((d + v_start) at time zone 'Asia/Manila', (d + v_end) at time zone 'Asia/Manila', '[)');
        select count(*) filter (where kind <> 'adhoc'), count(*) filter (where kind = 'adhoc') into n_other, n_adhoc
          from bookings where room_id = v_room.id and status in ('confirmed','pending','provisional') and time_range && rng;
        -- Priority: a class schedule outranks ad hoc bookings (displaced), but never another class/event,
        -- and a request that still needs approval never displaces anyone.
        if n_other > 0 or (n_adhoc > 0 and not inst) then conf := conf + 1;
        else occ := occ + 1; disp := disp + n_adhoc; end if;
      end loop;
      if cardinality(errs) = 0 and occ = 0 and conf = 0 then errs := errs || 'No dates left in this semester (holidays, exam weeks or past dates)'::text; end if;
    end if;

    out := out || jsonb_build_object('row', r.n, 'errors', to_jsonb(errs), 'needs_approval', not inst,
                                     'occurrences', occ, 'displaces', disp, 'conflicts', conf, 'calendar_skipped', skipc);
  end loop;
  return out;
end $$;
revoke all on function schedule_analyze(uuid, uuid, jsonb) from public, anon, authenticated;

create or replace function _head_dept() returns uuid language plpgsql stable security definer set search_path = public as $$
declare d uuid;
begin
  if not has_role('dept_head') then raise exception 'forbidden: dept head only'; end if;
  select department_id into d from profiles where id = auth.uid();
  if d is null then raise exception 'your account has no department'; end if;
  return d;
end $$;
revoke all on function _head_dept() from public, anon, authenticated;

-- Stage rows AFTER the head has seen and edited them in the preview. Nothing is reserved yet.
create or replace function create_schedule_import(p_kind text, p_semester uuid, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d uuid := _head_dept(); new_id uuid;
begin
  if p_kind not in ('csv','excel','pdf','photo','manual') then raise exception 'invalid source'; end if;
  insert into schedule_imports(department_id, created_by, source_kind, parsed, semester_id) values (d, auth.uid(), p_kind, p_rows, p_semester) returning schedule_imports.id into new_id;
  return jsonb_build_object('id', new_id, 'analysis', schedule_analyze(d, p_semester, p_rows));
end $$;

create or replace function update_schedule_import(p_import uuid, p_semester uuid, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d uuid := _head_dept();
begin
  update schedule_imports set parsed = p_rows, semester_id = p_semester where id = p_import and created_by = auth.uid() and status = 'preview';
  if not found then raise exception 'import not found or already finished'; end if;
  return jsonb_build_object('id', p_import, 'analysis', schedule_analyze(d, p_semester, p_rows));
end $$;

create or replace function cancel_schedule_import(p_import uuid) returns void
language sql security definer set search_path = public as $$
  update schedule_imports set status = 'cancelled' where id = p_import and created_by = auth.uid() and status = 'preview'
$$;

-- Confirm: re-validates on the server (authoritative), then books every occurrence through book_room().
create or replace function confirm_schedule_import(p_import uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  d uuid := _head_dept(); imp schedule_imports; sem academic_calendar; today date := (now() at time zone 'Asia/Manila')::date; w_start date;
  an jsonb; r record; v_room rooms; inst boolean; series uuid; dt date; rng tstzrange; v_start time; v_end time; v_day int;
  n_other int; n_adhoc int; created int := 0; pending int := 0; displaced int := 0; skipped jsonb := '[]'; cal_skipped int := 0; b bookings; bump record;
begin
  select * into imp from schedule_imports where id = p_import and created_by = auth.uid() for update;
  if not found then raise exception 'import not found'; end if;
  if imp.status <> 'preview' then raise exception 'this import was already %', imp.status; end if;
  an := schedule_analyze(d, imp.semester_id, imp.parsed);
  if exists (select 1 from jsonb_array_elements(an) e where jsonb_array_length(e->'errors') > 0) then
    raise exception 'fix the highlighted rows before confirming';
  end if;
  select * into sem from academic_calendar where id = imp.semester_id;
  w_start := greatest(sem.start_date, today);

  for r in select t.j, t.n from jsonb_array_elements(imp.parsed) with ordinality as t(j, n) loop
    select * into v_room from rooms where id = _safe_uuid(r.j->>'room_id');
    v_day := _safe_int(r.j->>'day'); v_start := _safe_time(r.j->>'start'); v_end := _safe_time(r.j->>'end');
    inst := v_room.owner_department_id is null or v_room.owner_department_id = d;
    series := gen_random_uuid();
    for dt in select g::date from generate_series(w_start, sem.end_date, interval '1 day') g where extract(dow from g)::int = v_day loop
      if exists (select 1 from academic_calendar c where c.kind in ('holiday','exam_week') and dt between c.start_date and c.end_date) then
        cal_skipped := cal_skipped + 1; continue;
      end if;
      rng := tstzrange((dt + v_start) at time zone 'Asia/Manila', (dt + v_end) at time zone 'Asia/Manila', '[)');
      select count(*) filter (where kind <> 'adhoc'), count(*) filter (where kind = 'adhoc') into n_other, n_adhoc
        from bookings where room_id = v_room.id and status in ('confirmed','pending','provisional') and time_range && rng;
      if n_other > 0 or (n_adhoc > 0 and not inst) then
        skipped := skipped || jsonb_build_object('row', r.n, 'date', dt, 'reason', 'conflict'); continue;
      end if;
      if n_adhoc > 0 then   -- class schedules outrank ad hoc bookings: displace them and tell their owners
        for bump in select id, user_id from bookings where room_id = v_room.id and kind = 'adhoc' and status in ('confirmed','pending','provisional') and time_range && rng loop
          update bookings set status = 'cancelled' where id = bump.id;
          update approval_requests set decision = 'cancelled', decided_at = now(), note = 'Replaced by a class schedule' where booking_id = bump.id and decision is null;
          perform notify(bump.user_id, 'bumped', 'Your booking was replaced by a class schedule', v_room.name || ' is needed for a class. Tap to find another room.',
                         jsonb_build_object('start', lower(rng), 'end', upper(rng)));
          displaced := displaced + 1;
        end loop;
      end if;
      begin
        b := book_room(p_room => v_room.id, p_start => lower(rng), p_end => upper(rng), p_title => r.j->>'subject', p_source => 'schedule',
                       p_kind => 'class', p_user => auth.uid(), p_series => series);
        created := created + 1; if b.status = 'pending' then pending := pending + 1; end if;
      exception when others then
        if sqlerrm like 'conflict:%' then skipped := skipped || jsonb_build_object('row', r.n, 'date', dt, 'reason', 'conflict');
        else raise; end if;
      end;
    end loop;
  end loop;

  update schedule_imports set status = 'confirmed',
    result = jsonb_build_object('created', created, 'pending_approval', pending, 'displaced', displaced, 'calendar_skipped', cal_skipped, 'skipped', skipped)
   where id = p_import;
  perform audit('schedule_imported', 'schedule_import', p_import, jsonb_build_object('created', created, 'displaced', displaced));
  return jsonb_build_object('created', created, 'pending_approval', pending, 'displaced', displaced, 'calendar_skipped', cal_skipped, 'skipped', skipped);
end $$;

-- =====================================================================================
-- CLEANLINESS PHOTOS  (AI is a first filter; humans decide)
-- =====================================================================================
alter table room_photos
  add column ai_notes text, add column blurred boolean not null default false, add column contest_reason text,
  add column reviewed_by uuid references profiles(id), add column reviewed_at timestamptz, add column review_note text;
create unique index room_photos_booking_uq on room_photos(booking_id);
alter table bookings add column photo_reminded_at timestamptz;

-- Flags go to the owning department's head (or deputy); shared rooms go to the registrar.
create or replace function can_review_room(p_room uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select case when r.owner_department_id is null then has_role('registrar')
                else has_role('dept_head') and exists (select 1 from departments d where d.id = r.owner_department_id and auth.uid() in (d.head_id, d.deputy_id)) end
    from rooms r where r.id = p_room), false)
$$;

create or replace function photo_recipients(p_room uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct u from (
    select d.head_id as u from rooms r join departments d on d.id = r.owner_department_id where r.id = p_room
    union all select d.deputy_id from rooms r join departments d on d.id = r.owner_department_id where r.id = p_room
    union all select p.id from profiles p, rooms r where r.id = p_room and r.owner_department_id is null and 'registrar' = any(p.roles) and p.active
  ) x join profiles pr on pr.id = x.u and pr.active where u is not null
$$;
revoke all on function photo_recipients(uuid) from public, anon, authenticated;

drop policy ph_read on room_photos;
create policy ph_read on room_photos for select to authenticated using (user_id = auth.uid() or can_review_room(room_id));

-- Called (as the user) before the camera opens and again before analysis: own, checked-in, recently ended, no photo yet.
create or replace function photo_eligibility(p_booking uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare b bookings; r rooms;
begin
  select * into b from bookings where id = p_booking;
  if not found or b.user_id <> auth.uid() then raise exception 'forbidden: not your booking'; end if;
  if b.status not in ('confirmed','completed') or b.checked_in_at is null then raise exception 'a photo is only needed after a booking you checked in to'; end if;
  if now() < upper(b.time_range) - interval '10 minutes' then raise exception 'too early: the photo is taken at the end of your booking'; end if;
  if now() > upper(b.time_range) + interval '6 hours' then raise exception 'the photo window for this booking has closed'; end if;
  if exists (select 1 from room_photos where booking_id = p_booking) then raise exception 'a photo was already submitted for this booking'; end if;
  select * into r from rooms where id = b.room_id;
  return jsonb_build_object('room_id', r.id, 'room_name', r.name, 'reference_path', r.reference_photo_path);
end $$;

-- SERVICE ROLE ONLY: store the (already blurred) photo's record and route the result.
create or replace function record_photo(p_user uuid, p_booking uuid, p_path text, p_ai clean_result, p_notes text, p_blurred boolean, p_days int)
returns room_photos
language plpgsql security definer set search_path = public as $$
declare b bookings; rn text; ph room_photos; rcpt uuid;
begin
  select * into b from bookings where id = p_booking;
  if not found or b.user_id <> p_user then raise exception 'forbidden: not your booking'; end if;
  select name into rn from rooms where id = b.room_id;
  insert into room_photos(booking_id, room_id, user_id, storage_path, ai_result, ai_notes, blurred, delete_after)
  values (p_booking, b.room_id, p_user, p_path, p_ai, left(p_notes, 500), p_blurred, now() + make_interval(days => least(greatest(p_days, 30), 90)))
  returning * into ph;
  if p_ai in ('needs_attention', 'unclear') then
    for rcpt in select photo_recipients(b.room_id) loop
      perform notify(rcpt, case when p_ai = 'needs_attention' then 'photo_flag' else 'photo_review' end,
        case when p_ai = 'needs_attention' then 'Cleanliness flag to review' else 'Photo needs a human look' end,
        rn || ' — the automatic check could not decide on its own.', jsonb_build_object('photo_id', ph.id));
    end loop;
  end if;
  perform notify(p_user, 'photo_result', case p_ai when 'clean' then 'Room photo received: looks clean' when 'needs_attention' then 'Room photo flagged for review' else 'Room photo sent for review' end,
    case when p_ai = 'needs_attention' then 'A person will review it. You can contest the flag from My Bookings.' end, jsonb_build_object('photo_id', ph.id, 'booking_id', p_booking));
  return ph;
end $$;
revoke all on function record_photo(uuid, uuid, text, clean_result, text, boolean, int) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function record_photo(uuid, uuid, text, clean_result, text, boolean, int) to service_role;
  end if;
end $$;

-- The reviewer's decision is final and overrides the AI.
create or replace function review_photo(p_photo uuid, p_result clean_result, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare ph room_photos;
begin
  if p_result not in ('clean', 'needs_attention') then raise exception 'choose clean or needs attention'; end if;
  select * into ph from room_photos where id = p_photo;
  if not found or not can_review_room(ph.room_id) then raise exception 'forbidden: not the reviewer for this room'; end if;
  update room_photos set human_result = p_result, reviewed_by = auth.uid(), reviewed_at = now(), review_note = left(p_note, 500) where id = p_photo;
  perform notify(ph.user_id, 'photo_reviewed', case p_result when 'clean' then 'Your room photo was reviewed: all good' else 'Your room photo was reviewed: needs attention' end,
    p_note, jsonb_build_object('photo_id', p_photo, 'booking_id', ph.booking_id));
  perform audit('photo_reviewed', 'room_photo', p_photo, jsonb_build_object('result', p_result, 'ai', ph.ai_result));
end $$;

-- A user can contest a flag. Until a person decides, it no longer counts against the room.
create or replace function contest_photo(p_photo uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare ph room_photos; rcpt uuid;
begin
  select * into ph from room_photos where id = p_photo;
  if not found or ph.user_id <> auth.uid() then raise exception 'forbidden: not your photo'; end if;
  if ph.contested then raise exception 'you already contested this flag'; end if;
  if coalesce(ph.human_result, ph.ai_result) is distinct from 'needs_attention' then raise exception 'only a flagged photo can be contested'; end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'please tell the reviewer why (at least a few words)'; end if;
  update room_photos set contested = true, contest_reason = left(trim(p_reason), 500), human_result = 'unclear', reviewed_at = null, reviewed_by = null where id = p_photo;
  for rcpt in select photo_recipients(ph.room_id) loop
    perform notify(rcpt, 'photo_contest', 'A cleanliness flag was contested', left(trim(p_reason), 200), jsonb_build_object('photo_id', p_photo));
  end loop;
  perform audit('photo_contested', 'room_photo', p_photo);
end $$;

create or replace function send_photo_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; r record;
begin
  for r in select b.id, b.user_id, rm.name as rname from bookings b join rooms rm on rm.id = b.room_id
           where b.status = 'confirmed' and b.kind = 'adhoc' and b.checked_in_at is not null and b.photo_reminded_at is null
             and upper(b.time_range) between now() - interval '2 hours' and now() - interval '2 minutes'
             and not exists (select 1 from room_photos p where p.booking_id = b.id) loop
    perform notify(r.user_id, 'photo_reminder', 'Please take a quick photo of the room', r.rname || ' — one photo after you leave.', jsonb_build_object('booking_id', r.id));
    update bookings set photo_reminded_at = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function send_photo_reminders() from public, anon, authenticated;

-- ---------- Storage (Supabase only; skipped where the storage schema does not exist) ----------
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    execute $q$ insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
      ('room-photos', 'room-photos', false, 5242880, array['image/jpeg']),
      ('room-reference', 'room-reference', false, 5242880, array['image/jpeg','image/png','image/webp'])
      on conflict (id) do nothing $q$;
    execute $q$ create policy rw_ref_read on storage.objects for select to authenticated using (bucket_id = 'room-reference') $q$;
    execute $q$ create policy rw_ref_write on storage.objects for insert to authenticated with check (bucket_id = 'room-reference' and public.has_role('registrar')) $q$;
    execute $q$ create policy rw_ref_update on storage.objects for update to authenticated using (bucket_id = 'room-reference' and public.has_role('registrar')) $q$;
    execute $q$ create policy rw_ref_delete on storage.objects for delete to authenticated using (bucket_id = 'room-reference' and public.has_role('registrar')) $q$;
    -- Clients can only READ cleanliness photos they own or are the reviewer for; all writes go through the Edge Function.
    execute $q$ create policy rw_photo_read on storage.objects for select to authenticated using (bucket_id = 'room-photos' and exists (
      select 1 from public.room_photos p where p.storage_path = name and (p.user_id = auth.uid() or public.can_review_room(p.room_id)))) $q$;
  end if;
end $$;
