-- Only Super Administrators may change department leadership assignments.
create or replace function guard_department_leadership_assignments() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null
    and not has_role('admin')
    and (old.head_id is distinct from new.head_id or old.deputy_id is distinct from new.deputy_id) then
    raise exception 'forbidden: Super Administrator assignment required';
  end if;
  return new;
end $$;

create trigger departments_guard_leadership_assignments
before update of head_id, deputy_id on departments
for each row execute function guard_department_leadership_assignments();

create or replace function enforce_department_head_role() returns trigger
language plpgsql security definer set search_path = public as $$
declare is_assigned boolean;
begin
  select exists (
    select 1 from departments d where d.head_id = new.id or d.deputy_id = new.id
  ) into is_assigned;

  if is_assigned and (not new.active or not ('faculty' = any(new.roles))) then
    raise exception 'Remove the leadership assignment before deactivating this account or removing its Faculty role';
  end if;
  if is_assigned and not ('dept_head' = any(new.roles)) then
    new.roles := array_append(new.roles, 'dept_head'::app_role);
  elsif not is_assigned then
    new.roles := array_remove(new.roles, 'dept_head'::app_role);
  end if;
  return new;
end $$;

drop trigger profiles_department_head_role_update on profiles;
create trigger profiles_department_head_role_update
before update of active, roles on profiles
for each row execute function enforce_department_head_role();

create or replace function set_department_leadership(p_department uuid, p_head uuid, p_deputy uuid)
returns void language plpgsql security definer set search_path = public as $$
declare old_head uuid;
  old_deputy uuid;
begin
  if not has_role('admin') then raise exception 'forbidden: Super Administrator only'; end if;
  if p_head is null and p_deputy is not null then raise exception 'A deputy requires an assigned Head of Department'; end if;
  if p_head is not null and p_head = p_deputy then raise exception 'The Head and deputy must be different people'; end if;
  if p_head is not null and not exists (
    select 1 from profiles where id = p_head and active and 'faculty' = any(roles)
  ) then raise exception 'The Head must be an active Faculty member'; end if;
  if p_deputy is not null and not exists (
    select 1 from profiles where id = p_deputy and active and 'faculty' = any(roles)
  ) then raise exception 'The deputy must be an active Faculty member'; end if;

  select head_id, deputy_id into old_head, old_deputy
  from departments where id = p_department for update;
  if not found then raise exception 'Department not found'; end if;

  update departments set head_id = p_head, deputy_id = p_deputy where id = p_department;
  perform audit('department_leadership_changed', 'department', p_department, jsonb_build_object(
    'old_head_id', old_head, 'old_deputy_id', old_deputy,
    'head_id', p_head, 'deputy_id', p_deputy));
end $$;

select public.lock_down_functions();
