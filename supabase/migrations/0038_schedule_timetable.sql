-- Role-scoped next class for Head of Department and Faculty dashboard cards.
create or replace function my_next_class(p_scope text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_department uuid;
  v_today date := (now() at time zone 'Asia/Manila')::date;
begin
  if p_scope = 'department' then
    if not has_role('dept_head') then raise exception 'forbidden: dept head only'; end if;
    v_department := my_department();
    if v_department is null then raise exception 'no department'; end if;
  elsif p_scope = 'faculty' then
    if not has_role('faculty') then raise exception 'forbidden: faculty only'; end if;
  else
    raise exception 'invalid scope';
  end if;

  return (
    select jsonb_build_object('id', x.id, 'title', x.title, 'room_name', x.room_name,
      'time_range', x.time_range, 'starts_today', x.local_start::date = v_today)
    from (
      select b.id, b.title, r.name as room_name, b.time_range, lower(b.time_range) at time zone 'Asia/Manila' as local_start
      from bookings b join rooms r on r.id = b.room_id
      where b.kind = 'class' and b.status = 'confirmed' and lower(b.time_range) >= now()
        and ((p_scope = 'department' and b.department_id = v_department)
          or (p_scope = 'faculty' and b.instructor_id = auth.uid()))
      order by ((lower(b.time_range) at time zone 'Asia/Manila')::date = v_today) desc, lower(b.time_range), b.id
      limit 1
    ) x
  );
end $$;

-- Keep the existing personal-booking card separate from the new class card.
create or replace function faculty_dashboard() returns jsonb
language sql stable security definer set search_path = public as $$
  with me as (select * from profiles where id = auth.uid()),
  nb as (
    select b.id, r.name as room_name, b.time_range, b.status
    from bookings b join rooms r on r.id = b.room_id
    where b.user_id = auth.uid() and b.kind <> 'class'
      and b.status in ('confirmed','pending','provisional') and upper(b.time_range) > now()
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

select public.lock_down_functions();
