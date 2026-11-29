-- 0012: Number of scheduled classes in each semester, for the Academic calendar (decision 2026-11-22). Counts only.
create or replace function term_class_counts() returns table (semester_id uuid, classes bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not has_role('registrar') then raise exception 'forbidden: registrar only'; end if;
  return query
    select c.id, (select count(*) from bookings b where b.kind = 'class' and b.status in ('confirmed', 'pending', 'completed')
                   and lower(b.time_range) >= (c.start_date::timestamp at time zone 'Asia/Manila')
                   and lower(b.time_range) < ((c.end_date + 1)::timestamp at time zone 'Asia/Manila'))
    from academic_calendar c where c.kind = 'semester';
end $$;

select lock_down_functions();
