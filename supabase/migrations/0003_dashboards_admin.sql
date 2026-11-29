-- Dashboards, role-change audit, and data safeguards.

-- New accounts start with NO roles ("awaiting a role"); an admin assigns them.
alter table profiles alter column roles set default '{}';

-- A room's URL code must differ from its typed short code (see walk_in), and both are stored upper-case.
alter table rooms
  add constraint rooms_codes_upper check (code = upper(code) and short_code = upper(short_code)),
  add constraint rooms_code_ne_short check (code <> short_code);

-- ---------- audit: role changes, activation, creation ----------
create or replace function profiles_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare other_admins int;
begin
  if tg_op = 'INSERT' then
    perform audit('user_created', 'profile', new.id, jsonb_build_object('name', new.full_name, 'roles', new.roles));
    return new;
  end if;
  select count(*) into other_admins from profiles where 'admin' = any(roles) and active and id <> old.id;
  if old.roles is distinct from new.roles then
    if 'admin' = any(old.roles) and not ('admin' = any(new.roles)) and other_admins = 0 then
      raise exception 'cannot remove the last admin';
    end if;
    perform audit('role_changed', 'profile', new.id, jsonb_build_object('name', new.full_name, 'from', old.roles, 'to', new.roles));
  end if;
  if old.active is distinct from new.active then
    if not new.active and 'admin' = any(new.roles) and other_admins = 0 then
      raise exception 'cannot deactivate the last admin';
    end if;
    perform audit(case when new.active then 'user_activated' else 'user_deactivated' end, 'profile', new.id, jsonb_build_object('name', new.full_name));
  end if;
  return new;
end $$;
create trigger profiles_audit_t after insert or update on profiles for each row execute function profiles_audit();

-- ---------- metrics helpers (utilization = booked minutes / 07:00-19:00 capacity) ----------
create or replace function util_pct(p_rooms uuid[], p_days int default 30) returns int
language sql stable security definer set search_path = public as $$
  select case when coalesce(array_length(p_rooms, 1), 0) = 0 then 0 else
    least(100, round(100.0 * coalesce((
      select sum(extract(epoch from upper(time_range) - lower(time_range)) / 60) from bookings
      where room_id = any(p_rooms) and status in ('confirmed','completed') and lower(time_range) >= now() - make_interval(days => p_days)
        and lower(time_range) <= now()), 0) / (array_length(p_rooms, 1) * 720.0 * p_days)))::int end
$$;

create or replace function util_by_dow(p_rooms uuid[]) returns jsonb
language sql stable security definer set search_path = public as $$
  with days as (
    select d::date as d from generate_series((now() at time zone 'Asia/Manila')::date - 29, (now() at time zone 'Asia/Manila')::date, interval '1 day') d),
  per_day as (
    select (lower(time_range) at time zone 'Asia/Manila')::date as d, sum(extract(epoch from upper(time_range) - lower(time_range)) / 60) as m
    from bookings where room_id = any(p_rooms) and status in ('confirmed','completed') and lower(time_range) >= now() - interval '30 days' and lower(time_range) <= now()
    group by 1),
  by_dow as (
    select extract(dow from days.d)::int as dow, count(*) as n, coalesce(sum(per_day.m), 0) as m
    from days left join per_day using (d) group by 1)
  select jsonb_agg(case when coalesce(array_length(p_rooms, 1), 0) = 0 then 0
    else least(100, round(100.0 * coalesce(b.m, 0) / (array_length(p_rooms, 1) * 720.0 * b.n)))::int end order by g.dow)
  from generate_series(0, 6) g(dow) left join by_dow b on b.dow = g.dow
$$;

create or replace function no_show_pct(p_rooms uuid[]) returns int
language sql stable security definer set search_path = public as $$
  with x as (
    select count(*) filter (where status = 'released') as missed, count(*) filter (where checked_in_at is not null) as ok
    from bookings where room_id = any(p_rooms) and kind = 'adhoc' and lower(time_range) >= now() - interval '30 days')
  select case when missed + ok = 0 then null else round(100.0 * missed / (missed + ok))::int end from x
$$;

create or replace function unread_notifications() returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from notifications where user_id = auth.uid() and read_at is null
$$;

-- ---------- Dept. Head ----------
create or replace function head_dashboard() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me profiles; ids uuid[];
begin
  if not has_role('dept_head') then raise exception 'forbidden: dept head only'; end if;
  select * into me from profiles where id = auth.uid();
  select coalesce(array_agg(id), '{}') into ids from rooms where owner_department_id = me.department_id and active;
  return jsonb_build_object(
    'department', (select name from departments where id = me.department_id),
    'full_name', me.full_name,
    'rooms', coalesce(array_length(ids, 1), 0),
    'approvals_waiting', (select count(*) from approval_requests where decision is null and auth.uid() in (approver_id, escalated_to)),
    'utilization_pct', util_pct(ids),
    'no_show_pct', no_show_pct(ids),
    'flags', (select count(*) from room_photos where room_id = any(ids) and taken_at >= now() - interval '30 days'
              and coalesce(human_result, ai_result) = 'needs_attention'),
    'util_by_day', util_by_dow(ids),
    'schedule', jsonb_build_object(
      'classes', (select count(*) from bookings where department_id = me.department_id and kind = 'class' and status = 'confirmed' and upper(time_range) > now()),
      'last_import', (select max(created_at) from schedule_imports where department_id = me.department_id and status = 'confirmed')));
end $$;

-- ---------- Registrar ----------
create or replace function registrar_dashboard() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not has_role('registrar') then raise exception 'forbidden: registrar only'; end if;
  return jsonb_build_object(
    'buildings', (select count(*) from buildings where active),
    'rooms', (select count(*) from rooms where active),
    'departments', (select count(*) from departments),
    'shared_rooms', (select count(*) from rooms where active and owner_department_id is null),
    'util_by_building', coalesce((select jsonb_agg(jsonb_build_object('name', b.name,
        'pct', util_pct((select coalesce(array_agg(r.id), '{}') from rooms r where r.building_id = b.id and r.active))) order by b.name)
        from buildings b where b.active), '[]'),
    'peak_hours', (select jsonb_agg(coalesce(c.n, 0) order by h.hr) from generate_series(0, 23) h(hr)
        left join (select extract(hour from lower(time_range) at time zone 'Asia/Manila')::int as hr, count(*) as n from bookings
                   where status in ('confirmed','completed') and lower(time_range) >= now() - interval '30 days' group by 1) c on c.hr = h.hr),
    'least_used', coalesce((select jsonb_agg(x) from (
        select jsonb_build_object('name', r.name, 'pct', util_pct(array[r.id])) as x from rooms r where r.active
        order by util_pct(array[r.id]), r.name limit 5) q), '[]'),
    'attention', jsonb_build_object(
      'maintenance', (select count(*) from rooms where under_maintenance and active),
      'overdue_approvals', (select count(*) from approval_requests where decision is null and respond_by < now()),
      'shared_flags', (select count(*) from room_photos p join rooms r on r.id = p.room_id
                       where r.owner_department_id is null and p.taken_at >= now() - interval '30 days'
                         and coalesce(p.human_result, p.ai_result) = 'needs_attention')));
end $$;

-- ---------- Admin ----------
create or replace function admin_dashboard() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not has_role('admin') then raise exception 'forbidden: admin only'; end if;
  return jsonb_build_object(
    'active_users', (select count(*) from profiles where active),
    'awaiting_role', (select count(*) from profiles where active and cardinality(roles) = 0),
    'by_role', jsonb_build_object(
      'admin', (select count(*) from profiles where active and 'admin' = any(roles)),
      'registrar', (select count(*) from profiles where active and 'registrar' = any(roles)),
      'dept_head', (select count(*) from profiles where active and 'dept_head' = any(roles)),
      'faculty', (select count(*) from profiles where active and 'faculty' = any(roles))),
    'recent', coalesce((select jsonb_agg(x) from (
        select jsonb_build_object('action', action, 'detail', detail, 'at', created_at) as x from audit_log
        where action in ('user_created','role_changed','user_activated','user_deactivated') order by id desc limit 8) q), '[]'));
end $$;
