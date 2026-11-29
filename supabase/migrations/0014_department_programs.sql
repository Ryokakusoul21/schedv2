-- 0014: Programs (strands) offered by a department (decision 2026-11-22).
-- Used for Senior High School, one department with several strands. College departments leave it empty.
alter table departments add column if not exists programs text[] not null default '{}';

-- Department schedule cards also list strands.
create or replace function department_schedules(p_week_start date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_from timestamptz; v_to timestamptz;
begin
  if not has_role('registrar') then raise exception 'forbidden: registrar only'; end if;
  if p_week_start is null then raise exception 'invalid week'; end if;
  v_from := (p_week_start::timestamp at time zone 'Asia/Manila');
  v_to := ((p_week_start + 7)::timestamp at time zone 'Asia/Manila');
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', d.id, 'name', d.name, 'programs', d.programs,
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

select lock_down_functions();
