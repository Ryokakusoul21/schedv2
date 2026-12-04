-- The Registrar's department assignments are the source of truth for Head of Department access.
create or replace function enforce_department_head_role() returns trigger
language plpgsql security definer set search_path = public as $$
declare is_assigned boolean;
begin
  select exists (
    select 1 from departments d where d.head_id = new.id or d.deputy_id = new.id
  ) into is_assigned;

  if is_assigned and not ('dept_head' = any(new.roles)) then
    new.roles := array_append(new.roles, 'dept_head'::app_role);
  elsif not is_assigned then
    new.roles := array_remove(new.roles, 'dept_head'::app_role);
  end if;
  return new;
end $$;

create trigger profiles_department_head_role_insert
before insert on profiles
for each row execute function enforce_department_head_role();
create trigger profiles_department_head_role_update
before update of roles on profiles
for each row execute function enforce_department_head_role();

create or replace function sync_department_head_roles() returns trigger
language plpgsql security definer set search_path = public as $$
declare affected_id uuid;
  affected_ids uuid[];
begin
  if tg_op = 'INSERT' then
    affected_ids := array[new.head_id, new.deputy_id];
  elsif tg_op = 'DELETE' then
    affected_ids := array[old.head_id, old.deputy_id];
  else
    affected_ids := array[old.head_id, old.deputy_id, new.head_id, new.deputy_id];
  end if;

  for affected_id in
    select distinct id from unnest(affected_ids) as assigned(id) where id is not null
  loop
    update profiles p
    set roles = case
      when exists (select 1 from departments d where d.head_id = affected_id or d.deputy_id = affected_id)
        then case when 'dept_head' = any(p.roles) then p.roles else array_append(p.roles, 'dept_head'::app_role) end
      else array_remove(p.roles, 'dept_head'::app_role)
    end
    where p.id = affected_id;
  end loop;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

create trigger departments_sync_head_roles_write
after insert or delete on departments
for each row execute function sync_department_head_roles();
create trigger departments_sync_head_roles_update
after update of head_id, deputy_id on departments
for each row execute function sync_department_head_roles();

-- Registrars need the names of active Faculty to choose new heads and deputies.
drop policy prof_read on profiles;
create policy prof_read on profiles for select to authenticated using (
  id = auth.uid()
  or exists (select 1 from bookings b where b.user_id = profiles.id)
  or exists (select 1 from room_photos p where p.user_id = profiles.id)
  or (has_role('registrar') and ('dept_head' = any (roles) or (active and 'faculty' = any (roles))))
);

-- Bring existing accounts into line with current Registrar assignments.
update profiles p
set roles = case
  when exists (select 1 from departments d where d.head_id = p.id or d.deputy_id = p.id)
    then case when 'dept_head' = any(p.roles) then p.roles else array_append(p.roles, 'dept_head'::app_role) end
  else array_remove(p.roles, 'dept_head'::app_role)
end
where ('dept_head' = any(p.roles)) is distinct from exists (
  select 1 from departments d where d.head_id = p.id or d.deputy_id = p.id
);

create or replace function lock_down_functions() returns void
language plpgsql as $$
declare f record;
  internal text[] := array[
    'notify', 'audit', 'util_pct', 'util_by_dow', 'no_show_pct', 'qr_token', 'rank_rooms', 'walk_in', 'record_photo',
    'ai_check_and_log', 'schedule_analyze', 'send_reminders', 'send_photo_reminders', 'release_no_shows', 'escalate_overdue',
    'photo_recipients', '_head_dept', '_safe_time', '_safe_int', '_safe_uuid', 'lock_down_functions',
    '_building_code', '_floor_name', 'import_norm', 'revoke_user_sessions',
    'enforce_department_head_role', 'sync_department_head_roles'
  ];
  has_anon boolean := exists (select 1 from pg_roles where rolname = 'anon');
  has_auth boolean := exists (select 1 from pg_roles where rolname = 'authenticated');
  has_service boolean := exists (select 1 from pg_roles where rolname = 'service_role');
begin
  for f in select p.oid::regprocedure as sig, p.proname, p.prorettype = 'trigger'::regtype as is_trigger
    from pg_proc p where p.pronamespace = 'public'::regnamespace
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('revoke all on function %s from public', f.sig);
    if has_anon then execute format('revoke all on function %s from anon', f.sig); end if;
    if f.is_trigger or f.proname = any (internal) then
      if has_auth then execute format('revoke all on function %s from authenticated', f.sig); end if;
    elsif has_auth then execute format('grant execute on function %s to authenticated', f.sig); end if;
    if has_service then execute format('grant execute on function %s to service_role', f.sig); end if;
  end loop;
end $$;
select public.lock_down_functions();
