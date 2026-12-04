-- Keep the account that imported a class as its booking owner, and link its instructor separately.
alter table bookings add column instructor_id uuid references profiles(id) on delete set null;
create index bookings_instructor_idx on bookings(instructor_id, lower(time_range)) where instructor_id is not null;

drop policy bk_read on bookings;
create policy bk_read on bookings for select to authenticated using (
  user_id = auth.uid()
  or (instructor_id = auth.uid() and has_role('faculty'))
  or is_booking_approver(id)
  or can_review_room(room_id)
  or (kind = 'class' and department_id is not null and department_id = my_department() and has_role('dept_head'))
);

drop policy prof_read on profiles;
create policy prof_read on profiles for select to authenticated using (
  id = auth.uid()
  or exists (select 1 from bookings b where b.user_id = profiles.id and (
       b.user_id = auth.uid() or is_booking_approver(b.id) or can_review_room(b.room_id)
       or (b.kind = 'class' and b.department_id = my_department() and has_role('dept_head'))
     ))
  or exists (select 1 from room_photos p where p.user_id = profiles.id)
  or (has_role('registrar') and ('dept_head' = any (roles) or (active and 'faculty' = any (roles))))
  or (has_role('dept_head') and active and department_id = my_department() and 'faculty' = any (roles))
);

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
    if nullif(trim(r.j->>'faculty_id'), '') is not null and not exists (
      select 1 from profiles p where p.id = _safe_uuid(r.j->>'faculty_id') and p.department_id = p_dept
        and p.active and 'faculty' = any(p.roles)
    ) then errs := errs || 'The linked Faculty account is no longer active in this department'::text; end if;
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
    v_faculty := _safe_uuid(r.j->>'faculty_id');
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

  update schedule_imports set status = 'confirmed',
    result = jsonb_build_object('created', created, 'pending_approval', pending, 'displaced', displaced, 'calendar_skipped', cal_skipped, 'skipped', skipped)
   where id = p_import;
  perform audit('schedule_imported', 'schedule_import', p_import, jsonb_build_object('created', created, 'displaced', displaced));
  return jsonb_build_object('created', created, 'pending_approval', pending, 'displaced', displaced, 'calendar_skipped', cal_skipped, 'skipped', skipped);
end $$;

create or replace function faculty_dashboard() returns jsonb
language sql stable security definer set search_path = public as $$
  with me as (select * from profiles where id = auth.uid()),
  nb as (
    select b.id, r.name as room_name, b.time_range, b.status
    from bookings b join rooms r on r.id = b.room_id
    where ((b.user_id = auth.uid() and b.kind <> 'class') or (b.instructor_id = auth.uid() and has_role('faculty'))) and b.status in ('confirmed','pending','provisional') and upper(b.time_range) > now()
    order by lower(b.time_range) limit 1),
  past as (
    select count(*) filter (where checked_in_at is not null) as ci, count(*) as total
    from bookings where user_id = auth.uid() and kind = 'adhoc' and status in ('confirmed','completed','released')
      and upper(time_range) < now()),
  photo as (select ai_result, human_result from room_photos where user_id = auth.uid() order by taken_at desc limit 1)
  select jsonb_build_object(
    'full_name', (select full_name from me),
    'department', (select d.name from me join departments d on d.id = me.department_id),
    'next_booking', (select to_jsonb(nb) from nb),
    'bookings_count', (select count(*) from bookings where ((user_id = auth.uid() and kind <> 'class') or (instructor_id = auth.uid() and has_role('faculty'))) and status in ('confirmed','pending','provisional') and upper(time_range) > now()),
    'awaiting_approval', (select count(*) from bookings where user_id = auth.uid() and status = 'pending'),
    'checkin_rate', (select case when total = 0 then null else round(100.0 * ci / total) end from past),
    'last_photo', (select coalesce(human_result, ai_result) from photo),
    'unread_notifications', (select count(*) from notifications where user_id = auth.uid() and read_at is null)
  )
$$;

create or replace function my_next_booking() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('room',r.name,'title',b.title,'range',b.time_range::text,'status',b.status)
  from bookings b join rooms r on r.id=b.room_id where ((b.user_id=auth.uid() and b.kind<>'class') or (b.instructor_id=auth.uid() and has_role('faculty'))) and can_book_now()
    and b.status in ('confirmed','pending','provisional') and lower(b.time_range)>=now()
  order by lower(b.time_range),b.id limit 1
$$;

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
        'kind', x.kind, 'status', x.status, 'mine', x.user_id = auth.uid() or (x.instructor_id = auth.uid() and has_role('faculty')),
        'title', case when x.user_id = auth.uid() or (x.instructor_id = auth.uid() and has_role('faculty')) then x.title end
      ) order by lower(x.time_range))
      from bookings x join rooms r on r.id = x.room_id
      where r.active and x.status in ('confirmed', 'pending', 'provisional', 'completed') and x.time_range && tstzrange(v_from, v_to, '[)')), '[]')
  );
end $$;

create or replace function lock_down_functions() returns void
language plpgsql as $$
declare f record;
  internal text[] := array[
    'notify', 'audit', 'util_pct', 'util_by_dow', 'no_show_pct', 'qr_token', 'rank_rooms', 'walk_in', 'record_photo',
    'ai_check_and_log', 'schedule_analyze', 'send_reminders', 'send_photo_reminders', 'release_no_shows', 'escalate_overdue',
    'photo_recipients', '_head_dept', '_safe_time', '_safe_int', '_safe_uuid', 'lock_down_functions',
    '_building_code', '_floor_name', 'import_norm', 'revoke_user_sessions',
    'enforce_department_head_role', 'sync_department_head_roles'
  ];
  has_anon boolean := exists (select 1 from pg_roles where rolname = 'anon');
  has_auth boolean := exists (select 1 from pg_roles where rolname = 'authenticated');
  has_service boolean := exists (select 1 from pg_roles where rolname = 'service_role');
begin
  for f in select p.oid::regprocedure as sig, p.proname, p.prorettype = 'trigger'::regtype as is_trigger
    from pg_proc p where p.pronamespace = 'public'::regnamespace
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('revoke all on function %s from public', f.sig);
    if has_anon then execute format('revoke all on function %s from anon', f.sig); end if;
    if f.is_trigger or f.proname = any (internal) then
      if has_auth then execute format('revoke all on function %s from authenticated', f.sig); end if;
    elsif has_auth then execute format('grant execute on function %s to authenticated', f.sig); end if;
    if has_service then execute format('grant execute on function %s to service_role', f.sig); end if;
  end loop;
end $$;
select public.lock_down_functions();
