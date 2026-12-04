-- Department Heads can see faculty-level booking activity and class patterns for their own department.
create or replace function department_operations_analytics(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_department uuid;
  v_from timestamptz;
  v_to timestamptz;
begin
  if not has_role('dept_head') then raise exception 'forbidden: dept head only'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then raise exception 'invalid range'; end if;

  v_department := my_department();
  if v_department is null then raise exception 'no department'; end if;
  v_from := p_from::timestamp at time zone 'Asia/Manila';
  v_to := (p_to + 1)::timestamp at time zone 'Asia/Manila';

  return jsonb_build_object(
    'department', (select name from departments where id = v_department),
    'faculty_count', (select count(*) from profiles where department_id = v_department and 'faculty' = any(roles)),
    'active_count', (select count(*) from profiles where department_id = v_department and 'faculty' = any(roles) and active),
    'inactive_count', (select count(*) from profiles where department_id = v_department and 'faculty' = any(roles) and not active),
    'faculty', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id,
        'name', p.full_name,
        'active', p.active,
        'bookings', (select count(*) from bookings b where b.user_id = p.id and b.kind <> 'class'
          and b.status in ('confirmed','completed') and lower(b.time_range) >= v_from and lower(b.time_range) < v_to),
        'classes', (select count(*) from bookings b where b.instructor_id = p.id and b.department_id = v_department and b.kind = 'class'
          and b.status in ('confirmed','completed') and lower(b.time_range) >= v_from and lower(b.time_range) < v_to),
        'booked_hours', coalesce((select round(sum(extract(epoch from upper(b.time_range) - lower(b.time_range)) / 3600.0), 1)
          from bookings b where ((b.user_id = p.id and b.kind <> 'class')
            or (b.instructor_id = p.id and b.department_id = v_department and b.kind = 'class'))
            and b.status in ('confirmed','completed') and lower(b.time_range) >= v_from and lower(b.time_range) < v_to), 0)
      ) order by p.active desc, p.full_name)
      from profiles p where p.department_id = v_department and 'faculty' = any(p.roles)
    ), '[]'),
    'rooms', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'code', x.code, 'name', x.name,
        'class_hours', x.class_hours, 'other_hours', x.other_hours, 'bookings', x.bookings)
        order by x.total_seconds desc, x.code)
      from (
        select r.id, r.code, r.name,
          round(coalesce(sum(extract(epoch from upper(b.time_range) - lower(b.time_range)) / 3600.0)
            filter (where b.kind = 'class'), 0), 1) as class_hours,
          round(coalesce(sum(extract(epoch from upper(b.time_range) - lower(b.time_range)) / 3600.0)
            filter (where b.kind <> 'class'), 0), 1) as other_hours,
          count(b.id) as bookings,
          coalesce(sum(extract(epoch from upper(b.time_range) - lower(b.time_range))), 0) as total_seconds
        from rooms r left join bookings b on b.room_id = r.id and b.status in ('confirmed','completed')
          and lower(b.time_range) >= v_from and lower(b.time_range) < v_to
        where r.active and r.owner_department_id = v_department group by r.id, r.code, r.name
      ) x
    ), '[]'),
    'schedule', jsonb_build_object(
      'confirmed_classes', (select count(*) from bookings b where b.department_id = v_department and b.kind = 'class'
        and b.status in ('confirmed','completed') and lower(b.time_range) >= v_from and lower(b.time_range) < v_to),
      'by_day', (select jsonb_agg(jsonb_build_object('day', g.dow, 'classes', coalesce(c.n, 0)) order by g.dow)
        from generate_series(0, 6) g(dow)
        left join (select extract(dow from lower(b.time_range) at time zone 'Asia/Manila')::int as dow, count(*) as n
          from bookings b where b.department_id = v_department and b.kind = 'class'
            and b.status in ('confirmed','completed') and lower(b.time_range) >= v_from and lower(b.time_range) < v_to
          group by 1) c on c.dow = g.dow)
    )
  );
end $$;

select public.lock_down_functions();
