-- Privacy: you see only what your job needs.
--
--   * bookings: your own; ones you approve; ones in rooms you review (the owning department's head/deputy, or the registrar for
--     Shared rooms); and your department's classes if you are a Dept. Head. Everyone else's bookings are invisible. Availability
--     for booking still works because it is computed by functions (room_status_now, find_rooms, room_scan), which return no
--     names or reasons.
--   * profiles: your own row; people whose bookings/photos you are allowed to see (so an approver sees the requester's NAME);
--     the registrar also sees Dept. Heads (to assign them). The EMAIL column is hidden from every signed-in user, and only the
--     admin can read emails, through admin_users().
--   * audit_log: the admin sees account events, the registrar sees everything else.
-- Policies that look at other tables go through SECURITY DEFINER helpers so Postgres never meets a policy loop.

create or replace function my_department() returns uuid
language sql stable security definer set search_path = public as $$
  select department_id from profiles where id = auth.uid()
$$;

create or replace function is_booking_approver(p_booking uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from approval_requests a where a.booking_id = p_booking and auth.uid() in (a.approver_id, a.escalated_to))
$$;

-- ---------- bookings ----------
drop policy bk_read on bookings;
create policy bk_read on bookings for select to authenticated using (
  user_id = auth.uid()
  or is_booking_approver(id)
  or can_review_room(room_id)
  or (kind = 'class' and department_id is not null and department_id = my_department() and has_role('dept_head'))
);

-- ---------- profiles ----------
drop policy prof_read on profiles;
create policy prof_read on profiles for select to authenticated using (
  id = auth.uid()
  or exists (select 1 from bookings b where b.user_id = profiles.id)       -- only bookings the policy above lets me see
  or exists (select 1 from room_photos p where p.user_id = profiles.id)    -- only photos I may review or own
  or (has_role('registrar') and 'dept_head' = any (roles))
);

-- Column-level: no signed-in user can read the email column of profiles (the admin uses admin_users()).
revoke select on profiles from authenticated, anon;
grant select (id, full_name, department_id, roles, active, created_at, email_notifications) on profiles to authenticated;

create or replace function admin_users() returns setof profiles
language plpgsql stable security definer set search_path = public as $$
begin
  if not has_role('admin') then raise exception 'forbidden: admin only'; end if;
  return query select * from profiles order by full_name;
end $$;

-- ---------- audit log ----------
drop policy al_read on audit_log;
create policy al_read on audit_log for select to authenticated using (
  (entity = 'profile' and has_role('admin')) or (entity <> 'profile' and has_role('registrar'))
);

select lock_down_functions();
