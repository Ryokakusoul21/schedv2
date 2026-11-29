-- Admin-issued credentials.
--
-- Accounts are created by an admin with a generated TEMPORARY password. Until the person has chosen their own password
-- (profiles.must_change_password = true) the SERVER, not just the screen, refuses them: has_role() and can_book_now() answer
-- "no", and book_room() refuses. The flag is cleared only by the change-password Edge Function (service role) after the
-- person proves they know the temporary password and sets a new one. There is deliberately no function a user can call to
-- clear it themselves.

alter table profiles add column must_change_password boolean not null default false;
-- Everyone may read the flag on rows they can already see (it is not sensitive), so the app can show the right screen.
grant select (must_change_password) on profiles to authenticated;

-- Every role check in the database goes through has_role(), so this one change locks the whole role-gated surface.
create or replace function has_role(r app_role) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select r = any(roles) and active and not must_change_password from profiles where id = auth.uid()), false)
$$;

create or replace function can_book_now() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select roles && array['faculty','dept_head','registrar']::app_role[] and active and not must_change_password
                   from profiles where id = auth.uid()), false)
$$;

-- book_room() is the one booking function (form, NLP, QR walk-in, schedule import). Re-declared with one added refusal.
create or replace function book_room(
  p_room uuid, p_start timestamptz, p_end timestamptz, p_title text,
  p_source booking_source, p_attendees int default null,
  p_kind booking_kind default 'adhoc', p_walk_in boolean default false,
  p_user uuid default null, p_series uuid default null
) returns bookings
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := coalesce(p_user, auth.uid());
  v_me profiles;
  v_room rooms;
  v_dept departments;
  v_status booking_status := 'confirmed';
  v_needs boolean := false;
  v_approver uuid;
  v_deadline timestamptz := now() + interval '24 hours';
  v_row bookings;
  v_first boolean := true;
begin
  -- p_user may only be supplied by trusted server code (service role has no auth.uid()).
  if p_user is not null and auth.uid() is not null and p_user <> auth.uid() then
    raise exception 'forbidden: cannot book for another user';
  end if;
  select * into v_me from profiles where id = v_uid and active;
  if not found then raise exception 'forbidden: no active account'; end if;
  if v_me.must_change_password then raise exception 'forbidden: choose your own password before booking rooms'; end if;
  -- Admin has no booking ability.
  if not (v_me.roles && array['faculty','dept_head','registrar']::app_role[]) then raise exception 'forbidden: this account cannot book rooms'; end if;
  if p_end <= p_start then raise exception 'invalid time range'; end if;
  if p_source <> 'schedule' and not p_walk_in and p_start < now() - interval '5 minutes' then raise exception 'cannot book in the past'; end if;
  if p_walk_in and p_start > now() + interval '1 minute' then raise exception 'walk-ins start now only'; end if;

  select * into v_room from rooms where id = p_room and active;
  if not found then raise exception 'room not found'; end if;
  if v_room.under_maintenance then raise exception 'room under maintenance'; end if;

  -- Class schedules and events are locked; only schedule import may create kind='class'.
  if p_kind = 'class' and p_source <> 'schedule' then raise exception 'forbidden: classes come from schedule import'; end if;
  if p_kind = 'class' and not (has_role('dept_head') or auth.uid() is null) then raise exception 'forbidden: dept head only'; end if;

  -- Ownership rule: another department's room needs the owning head's approval. Shared = instant.
  if v_room.owner_department_id is not null and v_room.owner_department_id is distinct from v_me.department_id then
    select * into v_dept from departments where id = v_room.owner_department_id;
    v_needs := true;
    v_approver := v_dept.head_id;
    if v_approver is null then raise exception 'that room''s department has no head assigned yet, so booking requests cannot be approved'; end if;
    if p_walk_in then
      if p_end > p_start + interval '2 hours' then raise exception 'provisional walk-ins max 2 hours'; end if;
      v_status := 'provisional';
    else
      v_status := 'pending';
    end if;
  end if;

  begin
    insert into bookings(room_id,user_id,department_id,title,kind,source,status,time_range,attendees,
                         needs_approval,approver_id,respond_by,walk_in,series_id,checked_in_at)
    values (p_room,v_uid,v_me.department_id,p_title,p_kind,p_source,v_status,tstzrange(p_start,p_end,'[)'),p_attendees,
            v_needs,v_approver,case when v_needs then v_deadline end,p_walk_in,p_series,
            case when p_walk_in then now() end)
    returning * into v_row;
  exception when exclusion_violation then
    raise exception 'conflict: room is already booked for that time' using errcode = 'P0001';
  end;

  if v_needs then
    v_first := p_series is null or not exists (select 1 from bookings where series_id = p_series and id <> v_row.id);
    insert into approval_requests(booking_id, approver_id, escalated_to, respond_by)
    values (v_row.id, v_approver, v_dept.deputy_id, v_deadline);
    if v_first then   -- one notification per recurring series, not one per date
    perform notify(v_approver, 'approval_request',
      case when p_walk_in then 'Provisional walk-in in your room' else 'New approval request' end,
      v_me.full_name || ' requested ' || v_room.name, jsonb_build_object('booking_id', v_row.id));
    perform notify(v_uid, 'request_sent', 'Request sent', 'Waiting for approval for ' || v_room.name,
      jsonb_build_object('booking_id', v_row.id));
    end if;
  end if;
  perform audit(case when p_walk_in then 'walk_in' else 'booking_created' end, 'booking', v_row.id,
    jsonb_build_object('source', p_source, 'status', v_status));
  return v_row;
end $$;

select lock_down_functions();
