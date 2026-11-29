-- QR walk-in. Token = HMAC(room code, rooms.qr_secret). Rotating qr_secret revokes every printed QR.
create or replace function qr_token(p_code text) returns text
language sql stable security definer set search_path = public, extensions as $$
  select substr(encode(hmac(code, qr_secret, 'sha256'), 'hex'), 1, 24) from rooms where code = p_code and active
$$;
revoke all on function qr_token(text) from public, anon, authenticated;

-- Registrar prints/shows the signed link; rotate to revoke.
create or replace function room_qr_link(p_room uuid) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare c text;
begin
  if not has_role('registrar') then raise exception 'forbidden: registrar only'; end if;
  select code into c from rooms where id = p_room;
  return '/r/' || c || '?t=' || qr_token(c);
end $$;

create or replace function revoke_room_qr(p_room uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not has_role('registrar') then raise exception 'forbidden: registrar only'; end if;
  update rooms set qr_secret = encode(gen_random_bytes(16), 'hex') where id = p_room;
  perform audit('qr_revoked', 'room', p_room);
end $$;

-- Live status for a scan. Anyone signed in (students included) can read it; can_book gates the action.
create or replace function room_scan(p_code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  r rooms; b buildings; cur bookings; nxt timestamptz; st text; me profiles; own uuid; mins int;
begin
  select * into r from rooms where (code = upper(p_code) or short_code = upper(p_code)) and active;
  if not found then return null; end if;
  select * into b from buildings where id = r.building_id;
  select * into me from profiles where id = auth.uid() and active;

  select * into cur from bookings
   where room_id = r.id and status in ('confirmed','pending','provisional') and time_range @> now() limit 1;
  select min(lower(time_range)) into nxt from bookings
   where room_id = r.id and status in ('confirmed','pending','provisional') and lower(time_range) > now();
  select id into own from bookings
   where room_id = r.id and user_id = auth.uid() and status in ('confirmed','provisional')
     and lower(time_range) - interval '10 minutes' <= now() and upper(time_range) > now() limit 1;

  st := case
    when r.under_maintenance then 'unavailable'
    when cur.id is not null and cur.kind = 'adhoc' and cur.status = 'confirmed' and cur.checked_in_at is null
         and lower(cur.time_range) + interval '15 minutes' <= now() then 'takeover'
    when cur.id is not null then 'in_use'
    when nxt is not null and nxt <= now() + interval '30 minutes' then 'class_soon'
    else 'free' end;
  mins := case when nxt is null then 120 else greatest(0, floor(extract(epoch from nxt - now()) / 60)::int) end;

  return jsonb_build_object(
    'room', jsonb_build_object('id', r.id, 'code', r.code, 'name', r.name, 'building', b.name, 'capacity', r.capacity),
    'status', st,
    'free_minutes', case when st in ('free','class_soon') then least(mins, 120)
                         when st = 'takeover' then least(coalesce(floor(extract(epoch from (select min(lower(time_range)) from bookings x where x.room_id = r.id and x.id <> cur.id and x.status in ('confirmed','pending','provisional') and lower(x.time_range) > now()) - now()) / 60)::int, 120), 120)
                         else 0 end,
    'busy_until', case when cur.id is not null then upper(cur.time_range) end,
    'needs_approval', r.owner_department_id is not null and r.owner_department_id is distinct from me.department_id,
    'can_book', coalesce(me.roles && array['faculty','dept_head','registrar']::app_role[], false),
    'own_booking_id', own);
end $$;

-- Walk-in. NOT callable by browsers: the Edge Function verifies presence (Wi-Fi / location) first,
-- authenticates the caller, then calls this with the service role.
create or replace function walk_in(p_user uuid, p_code text, p_token text, p_minutes int default 60)
returns bookings
language plpgsql security definer set search_path = public, extensions as $$
declare
  r rooms; me profiles; cur bookings; nxt timestamptz; cap int; v bookings; own uuid;
begin
  -- Two exclusive paths: a signed token must match the room's URL code; with no token only the typed short code is accepted.
  -- (Presence is verified by the Edge Function in both cases.)
  if p_token is not null then
    select * into r from rooms where code = upper(p_code) and active;
    if not found or p_token <> qr_token(r.code) then raise exception 'forbidden: invalid or revoked QR code'; end if;
  else
    select * into r from rooms where short_code = upper(p_code) and active;
    if not found then raise exception 'forbidden: invalid or revoked QR code'; end if;
  end if;
  select * into me from profiles where id = p_user and active;
  if not found or not (me.roles && array['faculty','dept_head','registrar']::app_role[]) then
    raise exception 'forbidden: only faculty can book walk-ins';
  end if;

  -- Scanning your own booking is a check-in, not a new booking.
  select id into own from bookings
   where room_id = r.id and user_id = p_user and status in ('confirmed','provisional')
     and lower(time_range) - interval '10 minutes' <= now() and upper(time_range) > now() limit 1;
  if own is not null then
    update bookings set checked_in_at = coalesce(checked_in_at, now()) where id = own returning * into v;
    perform audit('qr_check_in', 'booking', own);
    return v;
  end if;

  -- Take over an unused booking (past the 15-minute grace, never checked in).
  select * into cur from bookings
   where room_id = r.id and status = 'confirmed' and kind = 'adhoc' and checked_in_at is null
     and time_range @> now() and lower(time_range) + interval '15 minutes' <= now() limit 1;
  if cur.id is not null then
    update bookings set status = 'released' where id = cur.id;
    perform notify(cur.user_id, 'takeover', 'Your unused booking was taken over', r.name, jsonb_build_object('booking_id', cur.id));
    perform audit('takeover', 'booking', cur.id, jsonb_build_object('by', p_user));
  end if;

  -- Cap by the next scheduled booking.
  select min(lower(time_range)) into nxt from bookings
   where room_id = r.id and status in ('confirmed','pending','provisional') and lower(time_range) > now();
  cap := least(greatest(p_minutes, 1), 120);
  if nxt is not null then cap := least(cap, floor(extract(epoch from nxt - now()) / 60)::int); end if;
  if cap < 5 then raise exception 'conflict: less than 5 minutes free before the next booking'; end if;

  return book_room(r.id, now(), now() + make_interval(mins => cap), 'Walk-in', 'qr', null, 'adhoc', true, p_user);
end $$;
revoke all on function walk_in(uuid, text, text, int) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function walk_in(uuid, text, text, int) to service_role;
  end if;
end $$;

-- Owning head may revoke a provisional walk-in in their room.
create or replace function revoke_provisional(p_booking uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings; rm rooms; d departments;
begin
  select * into b from bookings where id = p_booking and status = 'provisional';
  if not found then raise exception 'not a provisional booking'; end if;
  select * into rm from rooms where id = b.room_id;
  select * into d from departments where id = rm.owner_department_id;
  if auth.uid() not in (d.head_id, d.deputy_id) or not has_role('dept_head') then raise exception 'forbidden: not the owning head'; end if;
  update bookings set status = 'cancelled' where id = p_booking;
  update approval_requests set decision = 'declined', decided_by = auth.uid(), decided_at = now(), note = 'Provisional walk-in revoked' where booking_id = p_booking and decision is null;
  perform notify(b.user_id, 'declined', 'Walk-in revoked', 'The owning department revoked your provisional booking.', jsonb_build_object('booking_id', p_booking));
  perform audit('provisional_revoked', 'booking', p_booking);
end $$;
