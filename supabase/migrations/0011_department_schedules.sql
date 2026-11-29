-- 0011: Registrar view of each department's class schedule (decision 2026-11-22).
-- Class reservations only (kind = 'class'): subject title, room and time. Never faculty names; ad-hoc and event bookings are excluded.

create or replace function department_schedules(p_week_start date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_from timestamptz; v_to timestamptz;
begin
  if not has_role('registrar') then raise exception 'forbidden: registrar only'; end if;
  if p_week_start is null then raise exception 'invalid week'; end if;
  v_from := (p_week_start::timestamp at time zone 'Asia/Manila');
  v_to := ((p_week_start + 7)::timestamp at time zone 'Asia/Manila');
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', d.id, 'name', d.name,
      'head', (select full_name from profiles p where p.id = d.head_id),
      'rooms', (select count(*) from rooms r where r.active and r.owner_department_id = d.id),
      'last_import', (select max(created_at) from schedule_imports s where s.department_id = d.id and s.status = 'confirmed'),
      'classes_week', (select count(*) from bookings b where b.department_id = d.id and b.kind = 'class'
                       and b.status in ('confirmed', 'pending') and lower(b.time_range) >= v_from and lower(b.time_range) < v_to),
      'classes_upcoming', (select count(*) from bookings b where b.department_id = d.id and b.kind = 'class'
                       and b.status in ('confirmed', 'pending') and upper(b.time_range) > now()),
      -- Monday first: index 0 = Monday ... 6 = Sunday
      'by_day', (select jsonb_agg(coalesce(c.n, 0) order by g.i) from generate_series(0, 6) g(i)
                 left join (select ((extract(isodow from lower(b.time_range) at time zone 'Asia/Manila'))::int - 1) as i, count(*) as n
                            from bookings b where b.department_id = d.id and b.kind = 'class' and b.status in ('confirmed', 'pending')
                              and lower(b.time_range) >= v_from and lower(b.time_range) < v_to group by 1) c on c.i = g.i)
    ) order by d.name) from departments d), '[]');
end $$;

create or replace function department_timetable(p_department uuid, p_week_start date)
returns table (room_code text, room_name text, starts timestamptz, ends timestamptz, title text, status booking_status)
language plpgsql stable security definer set search_path = public as $$
begin
  if not has_role('registrar') then raise exception 'forbidden: registrar only'; end if;
  if p_department is null or p_week_start is null then raise exception 'invalid week'; end if;
  return query
    select r.code, r.name, lower(b.time_range), upper(b.time_range), b.title, b.status
    from bookings b join rooms r on r.id = b.room_id
    where b.department_id = p_department and b.kind = 'class' and b.status in ('confirmed', 'pending')
      and b.time_range && tstzrange((p_week_start::timestamp at time zone 'Asia/Manila'), ((p_week_start + 7)::timestamp at time zone 'Asia/Manila'), '[)')
    order by r.code, 3;
end $$;

select lock_down_functions();
