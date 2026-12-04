-- Department Heads are assigned one department at a time from the Super Administrator's user editor; Deputies are retired.
drop trigger if exists departments_guard_leadership_assignments on public.departments;
create trigger departments_guard_head_assignment
before update of head_id on public.departments
for each row execute function public.guard_department_leadership_assignments();

create or replace function public.guard_department_leadership_assignments() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not has_role('admin') and old.head_id is distinct from new.head_id then
    raise exception 'forbidden: Super Administrator assignment required';
  end if;
  return new;
end $$;

create or replace function public.enforce_department_head_role() returns trigger
language plpgsql security definer set search_path = public as $$
declare is_assigned boolean;
begin
  select exists(select 1 from departments d where d.head_id=new.id) into is_assigned;
  if is_assigned and (not new.active or not ('faculty'=any(new.roles))) then
    raise exception 'Remove the Head of Department assignment before deactivating this account or removing its Faculty role';
  end if;
  if is_assigned and not ('dept_head'=any(new.roles)) then new.roles:=array_append(new.roles,'dept_head'::app_role);
  elsif not is_assigned then new.roles:=array_remove(new.roles,'dept_head'::app_role);
  end if;
  return new;
end $$;

create or replace function public.sync_department_head_roles() returns trigger
language plpgsql security definer set search_path = public as $$
declare affected_ids uuid[]; affected_id uuid;
begin
  if tg_op='INSERT' then affected_ids:=array[new.head_id];
  elsif tg_op='DELETE' then affected_ids:=array[old.head_id];
  else affected_ids:=array[old.head_id,new.head_id]; end if;
  for affected_id in select distinct id from unnest(affected_ids) as x(id) where id is not null loop
    update profiles p set roles=case
      when exists(select 1 from departments d where d.head_id=affected_id) then case when 'dept_head'=any(p.roles) then p.roles else array_append(p.roles,'dept_head'::app_role) end
      else array_remove(p.roles,'dept_head'::app_role) end
    where p.id=affected_id;
  end loop;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;

drop trigger if exists departments_sync_head_roles_update on public.departments;
create trigger departments_sync_head_roles_update after update of head_id on public.departments for each row execute function public.sync_department_head_roles();

-- Remove all former Deputy assignments, then reconcile the managed role against Head assignments only.
update public.departments set deputy_id=null where deputy_id is not null;
update public.profiles p set roles=case
  when exists(select 1 from public.departments d where d.head_id=p.id) then case when 'dept_head'=any(p.roles) then p.roles else array_append(p.roles,'dept_head'::app_role) end
  else array_remove(p.roles,'dept_head'::app_role) end
where ('dept_head'=any(p.roles)) is distinct from exists(select 1 from public.departments d where d.head_id=p.id);

drop function if exists public.set_department_leadership(uuid,uuid,uuid);

create or replace function public.admin_save_user(
  p_user uuid,
  p_roles app_role[],
  p_department uuid,
  p_head_department uuid
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_old uuid[];
  v_new uuid[];
  v_other uuid;
  v_profile profiles%rowtype;
begin
  if not has_role('admin') then raise exception 'forbidden: Super Administrator only'; end if;
  if p_roles is null or 'dept_head'=any(p_roles) then raise exception 'Head of Department access comes from the department assignment'; end if;
  select * into v_profile from profiles where id=p_user for update;
  if not found then raise exception 'User not found'; end if;
  if p_department is not null and not exists(select 1 from departments where id=p_department and active) then raise exception 'Choose an active department'; end if;
  if p_head_department is not null then
    if not v_profile.active or not ('faculty'=any(p_roles)) then raise exception 'The Head of Department must be an active Faculty member'; end if;
    if not exists(select 1 from departments where id=p_head_department and active) then raise exception 'Choose an active department for the Head assignment'; end if;
    select head_id into v_other from departments where id=p_head_department for update;
    if v_other is not null and v_other<>p_user then raise exception 'conflict: This department already has a Head of Department. Remove that assignment from the other user first'; end if;
  end if;
  select coalesce(array_agg(id order by id),'{}') into v_old from departments where head_id=p_user;
  update departments set head_id=null where head_id=p_user and id is distinct from p_head_department;
  if p_head_department is not null then update departments set head_id=p_user,deputy_id=null where id=p_head_department and head_id is distinct from p_user; end if;
  update profiles set department_id=p_department,roles=p_roles where id=p_user;
  v_new := case when p_head_department is null then '{}'::uuid[] else array[p_head_department] end;
  if v_old is distinct from v_new then
    perform audit('department_head_assignment_changed','profile',p_user,jsonb_build_object('old_departments',v_old,'new_department',p_head_department));
  end if;
end $$;

select public.lock_down_functions();
