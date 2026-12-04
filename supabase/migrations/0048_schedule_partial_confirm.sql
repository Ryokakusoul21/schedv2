-- Schedule import: reserve the valid classes now and hold the rest as a draft; classes that need no room are saved as timetable entries.
alter table schedule_imports add column held_from uuid references schedule_imports(id) on delete set null;

create table class_sessions (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references departments(id),
  import_id uuid references schedule_imports(id) on delete set null,
  title text not null,
  time_range tstzrange not null,
  instructor_id uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index class_sessions_dept_idx on class_sessions(department_id, lower(time_range));
create index class_sessions_instructor_idx on class_sessions(instructor_id, lower(time_range)) where instructor_id is not null;
alter table class_sessions enable row level security;
-- Read-only for people; rows are written only by confirm_schedule_import.
create policy cs_read on class_sessions for select to authenticated using (
  (department_id = my_department() and has_role('dept_head'))
  or (instructor_id = auth.uid() and has_role('faculty'))
);

create or replace function schedule_analyze(p_dept uuid, p_semester uuid, p_rows jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  sem academic_calendar; today date := (now() at time zone 'Asia/Manila')::date; w_start date;
  out jsonb := '[]'; r record; v_nr boolean; errs text[]; v_day int; v_start time; v_end time; v_room rooms; inst boolean; ovl text;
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
    if nullif(trim(r.j->>'faculty_id'), '') is not null and not exists (
      select 1 from profiles p where p.id = _safe_uuid(r.j->>'faculty_id') and p.department_id = p_dept
        and p.active and 'faculty' = any(p.roles)
    ) then errs := errs || 'The linked Faculty account is no longer active in this department'::text; end if;
    -- A class marked "no room needed" (on-the-job training, thesis) holds no room and never needs one.
    v_nr := coalesce(r.j->>'no_room', '') = 'true';
    if not v_nr then
      select * into v_room from rooms where id = _safe_uuid(r.j->>'room_id');
      if v_room.id is null then errs := errs || 'Choose a room'::text;
      elsif not v_room.active then errs := errs || 'That room is no longer active'::text;
      elsif v_room.under_maintenance then errs := errs || 'That room is under maintenance'::text; end if;
    end if;

    if v_day is not null and v_start is not null and v_end is not null and v_end > v_start and v_room.id is not null then
      select string_agg(o.n::text, ', ' order by o.n) into ovl from jsonb_array_elements(p_rows) with ordinality as o(j, n)
       where o.n <> r.n and _safe_uuid(o.j->>'room_id') = v_room.id and _safe_int(o.j->>'day') = v_day
         and _safe_time(o.j->>'start') < v_end and _safe_time(o.j->>'end') > v_start;
      if ovl is not null then errs := errs || ('Overlaps row ' || ovl || ' in the same room'); end if;
    end if;

    if cardinality(errs) = 0 then
      inst := v_nr or v_room.owner_department_id is null or v_room.owner_department_id = p_dept;
      if not inst and (select head_id from departments where id = v_room.owner_department_id) is null then
        errs := errs || 'The department that owns this room has no head to approve requests'::text;
      end if;
      for d in select g::date from generate_series(w_start, sem.end_date, interval '1 day') g where extract(dow from g)::int = v_day and cardinality(errs) = 0 loop
        if exists (select 1 from academic_calendar c where c.kind = 'exam_week' and d between c.start_date and c.end_date) then
          skipc := skipc + 1; continue;
        end if;
        if v_nr then occ := occ + 1; continue; end if;
        rng := tstzrange((d + v_start) at time zone 'Asia/Manila', (d + v_end) at time zone 'Asia/Manila', '[)');
        select count(*) filter (where kind <> 'adhoc'), count(*) filter (where kind = 'adhoc') into n_other, n_adhoc
          from bookings where room_id = v_room.id and status in ('confirmed','pending','provisional') and time_range && rng;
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
  an jsonb; r record; v_room rooms; inst boolean; series uuid; dt date; rng tstzrange; v_start time; v_end time; v_day int; v_faculty uuid;
  n_other int; n_adhoc int; created int := 0; pending int := 0; displaced int := 0; skipped jsonb := '[]'; cal_skipped int := 0; b bookings; bump record;
  held jsonb := '[]'; held_id uuid; no_room_n int := 0; v_result jsonb;
begin
  select * into imp from schedule_imports where id = p_import and created_by = auth.uid() for update;
  if not found then raise exception 'import not found'; end if;
  if imp.status <> 'preview' then raise exception 'this import was already %', imp.status; end if;
  an := schedule_analyze(d, imp.semester_id, imp.parsed);
  -- Rows with errors are held back as a draft; the rest are reserved now.
  if not exists (select 1 from jsonb_array_elements(an) e where jsonb_array_length(e->'errors') = 0) then
    raise exception 'fix the highlighted rows before confirming';
  end if;
  select * into sem from academic_calendar where id = imp.semester_id;
  w_start := greatest(sem.start_date, today);

  for r in select t.j, t.n from jsonb_array_elements(imp.parsed) with ordinality as t(j, n) loop
    if jsonb_array_length(an -> (r.n::int - 1) -> 'errors') > 0 then held := held || jsonb_build_array(r.j); continue; end if;
    v_day := _safe_int(r.j->>'day'); v_start := _safe_time(r.j->>'start'); v_end := _safe_time(r.j->>'end');
    v_faculty := _safe_uuid(r.j->>'faculty_id');
    if coalesce(r.j->>'no_room', '') = 'true' then
      for dt in select g::date from generate_series(w_start, sem.end_date, interval '1 day') g where extract(dow from g)::int = v_day loop
        if exists (select 1 from academic_calendar c where c.kind = 'exam_week' and dt between c.start_date and c.end_date) then
          cal_skipped := cal_skipped + 1; continue;
        end if;
        insert into class_sessions(department_id, import_id, title, time_range, instructor_id)
          values (d, p_import, r.j->>'subject', tstzrange((dt + v_start) at time zone 'Asia/Manila', (dt + v_end) at time zone 'Asia/Manila', '[)'), v_faculty);
        no_room_n := no_room_n + 1;
      end loop;
      continue;
    end if;
    select * into v_room from rooms where id = _safe_uuid(r.j->>'room_id');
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
      if n_adhoc > 0 then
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
        if v_faculty is not null then update bookings set instructor_id = v_faculty where id = b.id; end if;
        created := created + 1; if b.status = 'pending' then pending := pending + 1; end if;
      exception when others then
        if sqlerrm like 'conflict:%' then skipped := skipped || jsonb_build_object('row', r.n, 'date', dt, 'reason', 'conflict');
        else raise; end if;
      end;
    end loop;
  end loop;

  if jsonb_array_length(held) > 0 then
    insert into schedule_imports(department_id, created_by, source_kind, parsed, semester_id, held_from)
      values (d, auth.uid(), imp.source_kind, held, imp.semester_id, p_import) returning id into held_id;
  end if;
  v_result := jsonb_build_object('created', created, 'pending_approval', pending, 'displaced', displaced, 'calendar_skipped', cal_skipped, 'skipped', skipped,
                               'held', jsonb_array_length(held), 'held_import', held_id, 'no_room', no_room_n);
  update schedule_imports set status = 'confirmed', result = v_result where id = p_import;
  perform audit('schedule_imported', 'schedule_import', p_import, jsonb_build_object('created', created, 'displaced', displaced, 'held', jsonb_array_length(held), 'no_room', no_room_n));
  return v_result;
end $$;

select lock_down_functions();
