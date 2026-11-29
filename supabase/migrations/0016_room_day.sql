-- Room timeline for Find a room: one day's rooms and busy blocks. Other people's bookings show only their kind.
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
    'holiday', (select label from academic_calendar where kind = 'holiday' and p_date between start_date and end_date order by start_date limit 1),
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
