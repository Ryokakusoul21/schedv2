-- RoomWise core schema. All booking paths call public.book_room().
create extension if not exists btree_gist;

-- ---------- enums ----------
create type app_role as enum ('admin','registrar','dept_head','faculty');
create type booking_source as enum ('form','nlp','qr','schedule');
create type booking_status as enum ('confirmed','pending','provisional','declined','cancelled','released','completed');
create type booking_kind as enum ('class','event','adhoc');   -- priority 1,2,3
create type clean_result as enum ('clean','needs_attention','unclear');

-- ---------- reference data ----------
create table buildings (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  active boolean not null default true
);

create table departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  head_id uuid,            -- fk added after profiles
  deputy_id uuid
);

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text,
  department_id uuid references departments(id),
  roles app_role[] not null default '{faculty}',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table departments
  add constraint departments_head_fk   foreign key (head_id)   references profiles(id),
  add constraint departments_deputy_fk foreign key (deputy_id) references profiles(id);

create table rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,                       -- used in /r/ROOM-CODE
  short_code text not null unique,                 -- typed fallback
  name text not null,
  building_id uuid not null references buildings(id),
  floor int not null default 1,
  capacity int not null check (capacity > 0),
  equipment text[] not null default '{}',
  accessible boolean not null default false,
  owner_department_id uuid references departments(id),   -- null = Shared
  under_maintenance boolean not null default false,
  qr_secret text not null default encode(gen_random_bytes(16),'hex'),  -- rotate to revoke QR
  reference_photo_path text,
  active boolean not null default true
);

create table academic_calendar (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('semester','holiday','exam_week')),
  label text not null,
  start_date date not null,
  end_date date not null check (end_date >= start_date)
);

-- ---------- bookings ----------
create table bookings (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references rooms(id),
  user_id uuid not null references profiles(id),
  department_id uuid references departments(id),
  title text not null,
  kind booking_kind not null default 'adhoc',
  source booking_source not null,
  status booking_status not null,
  time_range tstzrange not null,
  attendees int,
  needs_approval boolean not null default false,
  approver_id uuid references profiles(id),
  respond_by timestamptz,
  checked_in_at timestamptz,
  walk_in boolean not null default false,
  series_id uuid,
  created_at timestamptz not null default now(),
  constraint time_range_valid check (not isempty(time_range) and lower(time_range) < upper(time_range)),
  -- Double booking impossible: only live statuses occupy a room.
  constraint no_double_booking exclude using gist
    (room_id with =, time_range with &&)
    where (status in ('confirmed','pending','provisional'))
);
create index bookings_user_idx on bookings(user_id, lower(time_range));
create index bookings_room_idx on bookings(room_id);

create table waitlist (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id),
  room_id uuid references rooms(id),
  time_range tstzrange not null,
  created_at timestamptz not null default now(),
  notified_at timestamptz
);

create table approval_requests (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references bookings(id) on delete cascade,
  approver_id uuid not null references profiles(id),
  escalated_to uuid references profiles(id),
  respond_by timestamptz not null,
  decision text check (decision in ('approved','declined')),
  decided_by uuid references profiles(id),
  decided_at timestamptz,
  note text
);

create table room_photos (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id),
  room_id uuid not null references rooms(id),
  user_id uuid not null references profiles(id),
  storage_path text not null,
  taken_at timestamptz not null default now(),
  ai_result clean_result,
  human_result clean_result,
  contested boolean not null default false,
  delete_after timestamptz not null default now() + interval '60 days'
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id),
  type text not null,
  title text not null,
  body text,
  payload jsonb not null default '{}',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on notifications(user_id, created_at desc);

create table audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id uuid,
  detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table schedule_imports (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references departments(id),
  created_by uuid not null references profiles(id),
  source_kind text not null,               -- csv | pdf | photo | manual
  parsed jsonb not null,                   -- AI/parsed rows, awaiting human confirm
  status text not null default 'preview' check (status in ('preview','confirmed','cancelled')),
  created_at timestamptz not null default now()
);

-- ---------- helpers ----------
create or replace function has_role(r app_role) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select r = any(roles) and active from profiles where id = auth.uid()), false)
$$;

create or replace function audit(p_action text, p_entity text, p_id uuid, p_detail jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into audit_log(actor_id, action, entity, entity_id, detail) values (auth.uid(), p_action, p_entity, p_id, p_detail)
$$;

create or replace function notify(p_user uuid, p_type text, p_title text, p_body text default null, p_payload jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into notifications(user_id, type, title, body, payload) values (p_user, p_type, p_title, p_body, p_payload)
$$;

-- ---------- THE booking function (form, NLP, QR, schedule import all call this) ----------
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

-- ---------- approvals ----------
create or replace function decide_booking(p_booking uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_req approval_requests; v_b bookings;
begin
  select * into v_req from approval_requests where booking_id = p_booking and decision is null;
  if not found then raise exception 'no open request'; end if;
  if auth.uid() not in (v_req.approver_id, v_req.escalated_to) or not has_role('dept_head') then
    raise exception 'forbidden: not the approver';
  end if;
  update approval_requests set decision = case when p_approve then 'approved' else 'declined' end,
    decided_by = auth.uid(), decided_at = now(), note = p_note where id = v_req.id;
  update bookings set status = (case when p_approve then 'confirmed' else 'declined' end)::booking_status
    where id = p_booking returning * into v_b;
  perform notify(v_b.user_id, case when p_approve then 'approved' else 'declined' end,
    case when p_approve then 'Booking approved' else 'Booking declined' end, p_note, jsonb_build_object('booking_id', p_booking));
  perform audit('booking_decision', 'booking', p_booking, jsonb_build_object('approved', p_approve));
end $$;

-- Escalate overdue requests to the deputy; never auto-approve. Run on a schedule (pg_cron / Edge cron).
create or replace function escalate_overdue() returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; r record;
begin
  for r in select * from approval_requests where decision is null and respond_by < now() and escalated_to is not null loop
    perform notify(r.escalated_to, 'approval_request', 'Escalated approval request', 'Approver did not respond in time', jsonb_build_object('booking_id', r.booking_id));
    update approval_requests set respond_by = now() + interval '24 hours', approver_id = escalated_to, escalated_to = null where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- No-show: release confirmed bookings with no check-in 15 min after start, notify waitlist.
create or replace function release_no_shows() returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; r record; w record;
begin
  for r in select * from bookings
    where status = 'confirmed' and kind = 'adhoc' and checked_in_at is null
      and lower(time_range) + interval '15 minutes' < now() and upper(time_range) > now() loop
    update bookings set status = 'released' where id = r.id;
    perform notify(r.user_id, 'released', 'Booking released', 'No check-in within 15 minutes', jsonb_build_object('booking_id', r.id));
    for w in select * from waitlist where notified_at is null and (room_id = r.room_id or room_id is null) and time_range && r.time_range loop
      perform notify(w.user_id, 'waitlist', 'A room you wanted is free', null, jsonb_build_object('room_id', r.room_id));
      update waitlist set notified_at = now() where id = w.id;
    end loop;
    perform audit('no_show_release', 'booking', r.id);
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function check_in(p_booking uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update bookings set checked_in_at = now()
   where id = p_booking and user_id = auth.uid() and status in ('confirmed','provisional')
     and now() >= lower(time_range) - interval '10 minutes' and now() < upper(time_range);
  if not found then raise exception 'cannot check in'; end if;
end $$;

-- ---------- dashboard / availability RPCs (real data only) ----------
create or replace function faculty_dashboard() returns jsonb
language sql stable security definer set search_path = public as $$
  with me as (select * from profiles where id = auth.uid()),
  nb as (
    select b.id, r.name as room_name, b.time_range, b.status
    from bookings b join rooms r on r.id = b.room_id
    where b.user_id = auth.uid() and b.status in ('confirmed','pending','provisional') and upper(b.time_range) > now()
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
    'bookings_count', (select count(*) from bookings where user_id = auth.uid() and status in ('confirmed','pending','provisional') and upper(time_range) > now()),
    'awaiting_approval', (select count(*) from bookings where user_id = auth.uid() and status = 'pending'),
    'checkin_rate', (select case when total = 0 then null else round(100.0 * ci / total) end from past),
    'last_photo', (select coalesce(human_result, ai_result) from photo),
    'unread_notifications', (select count(*) from notifications where user_id = auth.uid() and read_at is null)
  )
$$;

create or replace function room_status_now() returns table (
  room_id uuid, name text, building text, capacity int, status text, free_until timestamptz
) language sql stable security definer set search_path = public as $$
  select r.id, r.name, b.name, r.capacity,
    case
      when r.under_maintenance then 'unavailable'
      when exists (select 1 from bookings x where x.room_id = r.id and x.status in ('confirmed','pending','provisional') and x.time_range @> now()) then 'occupied'
      when r.owner_department_id is not null and r.owner_department_id is distinct from (select department_id from profiles where id = auth.uid()) then 'needs_approval'
      else 'available' end,
    (select min(lower(x.time_range)) from bookings x where x.room_id = r.id and x.status in ('confirmed','pending','provisional') and lower(x.time_range) > now())
  from rooms r join buildings b on b.id = r.building_id
  where r.active
  order by 5, r.name
$$;

-- ---------- Row Level Security ----------
alter table profiles enable row level security;
alter table departments enable row level security;
alter table buildings enable row level security;
alter table rooms enable row level security;
alter table academic_calendar enable row level security;
alter table bookings enable row level security;
alter table waitlist enable row level security;
alter table approval_requests enable row level security;
alter table room_photos enable row level security;
alter table notifications enable row level security;
alter table audit_log enable row level security;
alter table schedule_imports enable row level security;

-- reference data: everyone signed in reads; registrar writes
create policy ref_read_b on buildings for select to authenticated using (true);
create policy ref_read_d on departments for select to authenticated using (true);
create policy ref_read_r on rooms for select to authenticated using (true);
create policy ref_read_c on academic_calendar for select to authenticated using (true);
create policy reg_w_b on buildings for all to authenticated using (has_role('registrar')) with check (has_role('registrar'));
create policy reg_w_d on departments for all to authenticated using (has_role('registrar')) with check (has_role('registrar'));
create policy reg_w_r on rooms for all to authenticated using (has_role('registrar')) with check (has_role('registrar'));
create policy reg_w_c on academic_calendar for all to authenticated using (has_role('registrar')) with check (has_role('registrar'));

-- profiles: read own (+ colleagues' names), admin manages
create policy prof_read on profiles for select to authenticated using (true);
create policy prof_admin on profiles for all to authenticated using (has_role('admin')) with check (has_role('admin'));

-- bookings: read all (availability must be visible); NO direct writes — only via RPCs
create policy bk_read on bookings for select to authenticated using (true);

create policy wl_own on waitlist for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy ar_read on approval_requests for select to authenticated
  using (auth.uid() in (approver_id, escalated_to) or exists (select 1 from bookings b where b.id = booking_id and b.user_id = auth.uid()));
create policy ph_read on room_photos for select to authenticated using (user_id = auth.uid() or has_role('dept_head') or has_role('registrar'));
create policy nt_own on notifications for select to authenticated using (user_id = auth.uid());
create policy nt_upd on notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy al_read on audit_log for select to authenticated using (has_role('registrar') or has_role('admin'));
create policy si_head on schedule_imports for all to authenticated using (created_by = auth.uid()) with check (created_by = auth.uid() and has_role('dept_head'));

revoke insert, update, delete on bookings from authenticated, anon;
revoke execute on function book_room from anon;
-- Direct profile writes by admin only; users cannot escalate their own roles (policy above is admin-only).
