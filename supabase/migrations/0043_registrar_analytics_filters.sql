-- Campus analytics can be narrowed to a building without exposing booking or faculty details.
create function analytics(p_from date, p_to date, p_scope text, p_department uuid, p_building uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_dept uuid;
  v_rooms uuid[];
  v_from timestamptz;
  v_to timestamptz;
  v_past_to date;
  v_days int;
begin
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then raise exception 'invalid range'; end if;
  if p_scope = 'campus' then
    if not (has_role('registrar') or has_role('admin')) then raise exception 'forbidden: registrar or admin only'; end if;
    v_dept := p_department;
  elsif p_scope = 'department' then
    if not has_role('dept_head') then raise exception 'forbidden: dept head only'; end if;
    v_dept := my_department();
    if v_dept is null then raise exception 'no department'; end if;
  else
    raise exception 'invalid scope';
  end if;

  select coalesce(array_agg(r.id), '{}') into v_rooms from rooms r
  where r.active and (v_dept is null or r.owner_department_id = v_dept)
    and (p_building is null or r.building_id = p_building);

  v_from := (p_from::timestamp at time zone 'Asia/Manila');
  v_to := ((p_to + 1)::timestamp at time zone 'Asia/Manila');
  v_past_to := least(p_to, (now() at time zone 'Asia/Manila')::date);
  v_days := greatest(0, v_past_to - p_from + 1);

  return (
    with scope_rooms as (
      select r.id, r.code, r.name, r.owner_department_id, b.name as building, b.id as building_id,
             extract(epoch from (b.closes_at - b.opens_at)) / 60 as open_min
      from rooms r join buildings b on b.id = r.building_id where r.id = any (v_rooms)),
    bk as (
      select bo.*, (lower(bo.time_range) at time zone 'Asia/Manila') as local_start,
             extract(epoch from upper(bo.time_range) - lower(bo.time_range)) / 60 as minutes
      from bookings bo where bo.room_id = any (v_rooms) and lower(bo.time_range) >= v_from and lower(bo.time_range) < v_to),
    used as (select * from bk where status in ('confirmed', 'completed')),
    used_past as (select * from used where local_start::date <= v_past_to and lower(time_range) <= now()),
    per_room as (
      select sr.id, sr.code, sr.name, sr.owner_department_id, sr.building, sr.building_id, sr.open_min,
             coalesce(sum(u.minutes), 0) as booked, count(u.id) as n
      from scope_rooms sr left join used_past u on u.room_id = sr.id group by 1, 2, 3, 4, 5, 6, 7),
    ar as (select a.*, bk.local_start from approval_requests a join bk on bk.id = a.booking_id)
    select jsonb_build_object(
      'scope', p_scope, 'from', p_from, 'to', p_to, 'days', v_days,
      'rooms', (select count(*) from scope_rooms),
      'bookings', (select count(*) from used),
      'booked_hours', (select round(coalesce(sum(minutes), 0) / 60.0, 1) from used),
      'available_hours', (select round(coalesce(sum(open_min), 0) * v_days / 60.0, 1) from per_room),
      'utilization_pct', (select case when v_days = 0 or coalesce(sum(open_min), 0) = 0 then null
          else least(100, round(100.0 * sum(booked) / (sum(open_min) * v_days)))::int end from per_room),
      'by_building', coalesce((select jsonb_agg(jsonb_build_object('name', building, 'rooms', rooms,
          'booked_hours', booked_hours, 'available_hours', available_hours, 'pct', pct) order by pct desc nulls last, building) from (
          select building, count(*) as rooms, round(sum(booked) / 60.0, 1) as booked_hours,
            round(sum(open_min) * v_days / 60.0, 1) as available_hours,
            case when v_days = 0 or sum(open_min) = 0 then null
              else least(100, round(100.0 * sum(booked) / (sum(open_min) * v_days)))::int end as pct
          from per_room group by building_id, building) x), '[]'),
      'by_room', coalesce((select jsonb_agg(jsonb_build_object('code', code, 'name', name, 'building', building, 'bookings', n,
          'booked_hours', round(booked / 60.0, 1), 'available_hours', round(open_min * v_days / 60.0, 1),
          'pct', case when v_days = 0 or open_min = 0 then null else least(100, round(100.0 * booked / (open_min * v_days)))::int end)
          order by booked desc, code) from per_room), '[]'),
      'utilization_by_department', coalesce((select jsonb_agg(jsonb_build_object('department', department, 'rooms', rooms,
          'booked_hours', booked_hours, 'available_hours', available_hours, 'pct', pct) order by pct desc nulls last, department) from (
          select coalesce(dpt.name, 'Shared rooms') as department, count(*) as rooms, round(sum(pr.booked) / 60.0, 1) as booked_hours,
            round(sum(pr.open_min) * v_days / 60.0, 1) as available_hours,
            case when v_days = 0 or sum(pr.open_min) = 0 then null
              else least(100, round(100.0 * sum(pr.booked) / (sum(pr.open_min) * v_days)))::int end as pct
          from per_room pr left join departments dpt on dpt.id = pr.owner_department_id group by coalesce(dpt.name, 'Shared rooms')) x), '[]'),
      'heatmap', (select jsonb_agg(row_counts order by dow) from (
          select d.dow, jsonb_agg(coalesce(c.n, 0) order by h.hr) as row_counts
          from generate_series(0, 6) d(dow) cross join generate_series(0, 23) h(hr)
          left join (select extract(dow from local_start)::int as dow, extract(hour from local_start)::int as hr, count(*) as n from used group by 1, 2) c
            on c.dow = d.dow and c.hr = h.hr group by d.dow) z),
      'trend', coalesce((select jsonb_agg(jsonb_build_object('date', d::date, 'hours', round(coalesce(m, 0) / 60.0, 1)) order by d) from (
          select g.d, (select sum(minutes) from used u where u.local_start::date = g.d::date) as m
          from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') g(d)) t), '[]'),
      'by_source', jsonb_build_object(
          'form', (select count(*) from used where source = 'form'), 'nlp', (select count(*) from used where source = 'nlp'),
          'qr', (select count(*) from used where source = 'qr'), 'schedule', (select count(*) from used where source = 'schedule')),
      'by_kind', jsonb_build_object(
          'class', (select count(*) from used where kind = 'class'), 'event', (select count(*) from used where kind = 'event'),
          'adhoc', (select count(*) from used where kind = 'adhoc')),
      'approvals', jsonb_build_object(
          'requests', (select count(*) from ar),
          'approved', (select count(*) from ar where decision = 'approved'),
          'declined', (select count(*) from ar where decision = 'declined'),
          'pending', (select count(*) from ar where decision is null),
          'overdue', (select count(*) from ar where decision is null and respond_by < now()),
          'escalated', (select count(*) from ar where escalated_to is not null),
          'median_hours', (select round((percentile_cont(0.5) within group (order by extract(epoch from a.decided_at - b.created_at) / 3600))::numeric, 1)
                           from ar a join bookings b on b.id = a.booking_id where a.decided_at is not null)),
      'approvals_by_department', case when p_scope = 'campus' then coalesce((select jsonb_agg(x order by x->>'department') from (
          select jsonb_build_object('department', dpt.name, 'requests', count(*),
                 'approved', count(*) filter (where a.decision = 'approved'),
                 'declined', count(*) filter (where a.decision = 'declined'),
                 'pending', count(*) filter (where a.decision is null),
                 'overdue', count(*) filter (where a.decision is null and a.respond_by < now()),
                 'median_hours', round((percentile_cont(0.5) within group (order by extract(epoch from a.decided_at - b.created_at) / 3600)
                                 filter (where a.decided_at is not null))::numeric, 1)) as x
          from ar a join bookings b on b.id = a.booking_id join rooms r on r.id = b.room_id join departments dpt on dpt.id = r.owner_department_id
          group by dpt.id, dpt.name) q), '[]') else null end,
      'no_show', jsonb_build_object(
          'released', (select count(*) from bk where status = 'released'),
          'checked_in', (select count(*) from bk where checked_in_at is not null),
          'walk_ins', (select count(*) from bk where walk_in)),
      'flags', (select count(*) from room_photos p where p.room_id = any (v_rooms) and p.taken_at >= v_from and p.taken_at < v_to
                and coalesce(p.human_result, p.ai_result) = 'needs_attention'),
      'waitlist', (select count(*) from waitlist w where w.created_at >= v_from and w.created_at < v_to
                   and (w.room_id is null and v_dept is null or w.room_id = any (v_rooms))),
      'demand_by_department', case when p_scope = 'department' then coalesce((select jsonb_agg(jsonb_build_object('department', name, 'requests', n) order by n desc, name) from (
          select dpt.name, count(*) as n from bk join profiles pr on pr.id = bk.user_id join departments dpt on dpt.id = pr.department_id
          where pr.department_id is distinct from v_dept and bk.needs_approval group by dpt.name) q), '[]') else null end
    ));
end $$;

select public.lock_down_functions();
