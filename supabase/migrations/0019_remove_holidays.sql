-- Holidays removed (decision 2026-11-26): the app no longer stores, shows or skips holidays. Exam weeks are still skipped.
-- Safe to run more than once. Do not use `supabase db push` here; paste this file into the Supabase SQL editor.

delete from academic_calendar where kind = 'holiday';

-- The calendar kind check is auto-named by the table definition; drop whichever check still lists 'holiday'.
do $$ declare c record; begin
  for c in select conname from pg_constraint
           where conrelid = 'academic_calendar'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%holiday%' loop
    execute format('alter table academic_calendar drop constraint %I', c.conname);
  end loop;
end $$;
alter table academic_calendar drop constraint if exists academic_calendar_kind_check;
alter table academic_calendar add constraint academic_calendar_kind_check check (kind in ('semester', 'exam_week'));

-- The four functions that used to look at holidays, redefined without them (bodies otherwise identical to 0005 and 0016).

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
        if exists (select 1 from academic_calendar c where c.kind = 'exam_week' and d between c.start_date and c.end_date) then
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
      if cardinality(errs) = 0 and occ = 0 and conf = 0 then errs := errs || 'No dates left in this semester (exam weeks or past dates)'::text; end if;
    end if;

    out := out || jsonb_build_object('row', r.n, 'errors', to_jsonb(errs), 'needs_approval', not inst,
                                     'occurrences', occ, 'displaces', disp, 'conflicts', conf, 'calendar_skipped', skipc);
  end loop;
  return out;
end $$;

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
      if exists (select 1 from academic_calendar c where c.kind = 'exam_week' and dt between c.start_date and c.end_date) then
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

create or replace function room_day(p_date date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_from timestamptz; v_to timestamptz; v_dept uuid;
begin
  if auth.uid() is null then raise exception 'forbidden'; end if;
  if p_date is null or p_date < current_date - 400 or p_date > current_date + 400 then raise exception 'invalid date'; end if;
  v_from := (p_date::timestamp at time zone 'Asia/Manila');
  v_to := ((p_date + 1)::timestamp at time zone 'Asia/Manila');
  select department_id into v_dept from profiles where id = auth.uid();
  return jsonb_build_object(
    'date', p_date,
    'rooms', coalesce((select jsonb_agg(jsonb_build_object(
        'id', r.id, 'code', r.code, 'name', r.name, 'room_type', r.room_type, 'capacity', r.capacity,
        'building', b.name, 'building_code', b.code, 'opens_at', b.opens_at, 'closes_at', b.closes_at,
        'available', r.status = 'available' and not r.under_maintenance and b.status <> 'closed',
        'needs_approval', r.owner_department_id is not null and r.owner_department_id is distinct from v_dept
      ) order by b.code, r.code)
      from rooms r join buildings b on b.id = r.building_id where r.active and b.active), '[]'),
    'blocks', coalesce((select jsonb_agg(jsonb_build_object(
        'room_id', x.room_id, 'starts', lower(x.time_range), 'ends', upper(x.time_range),
        'kind', x.kind, 'status', x.status, 'mine', x.user_id = auth.uid(),
        'title', case when x.user_id = auth.uid() then x.title end
      ) order by lower(x.time_range))
      from bookings x join rooms r on r.id = x.room_id
      where r.active and x.status in ('confirmed', 'pending', 'provisional', 'completed') and x.time_range && tstzrange(v_from, v_to, '[)')), '[]')
  );
end $$;

select lock_down_functions();
