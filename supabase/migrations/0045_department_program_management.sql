-- Normalize Registrar-managed programs, archive departments safely, and remove direct Registrar table writes.
alter table public.departments add column active boolean not null default true;

create table public.department_programs (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments(id) on delete restrict,
  name text not null check (length(trim(name)) between 1 and 80),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index department_programs_active_name_uq on public.department_programs(department_id, lower(name)) where archived_at is null;
alter table public.department_programs enable row level security;
create policy department_programs_read on public.department_programs for select to authenticated using (true);

insert into public.department_programs(department_id,name)
select d.id, trim(p.name)
from public.departments d
cross join lateral unnest(d.programs) p(name)
where trim(p.name) <> ''
on conflict do nothing;

create or replace function public.sync_department_program_names() returns trigger
language plpgsql security definer set search_path = public as $$
declare old_department uuid; new_department uuid;
begin
  if tg_op <> 'INSERT' then old_department := old.department_id; end if;
  if tg_op <> 'DELETE' then new_department := new.department_id; end if;
  if old_department is not null then
    update departments d set programs=coalesce((select array_agg(p.name order by lower(p.name),p.name) from department_programs p where p.department_id=old_department and p.archived_at is null),'{}') where d.id=old_department;
  end if;
  if new_department is not null and new_department is distinct from old_department then
    update departments d set programs=coalesce((select array_agg(p.name order by lower(p.name),p.name) from department_programs p where p.department_id=new_department and p.archived_at is null),'{}') where d.id=new_department;
  elsif new_department is not null and old_department is null then
    update departments d set programs=coalesce((select array_agg(p.name order by lower(p.name),p.name) from department_programs p where p.department_id=new_department and p.archived_at is null),'{}') where d.id=new_department;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
create trigger department_programs_sync after insert or update or delete on public.department_programs for each row execute function public.sync_department_program_names();

update public.departments d set programs=coalesce((select array_agg(p.name order by lower(p.name),p.name) from public.department_programs p where p.department_id=d.id and p.archived_at is null),'{}');

drop policy if exists reg_w_d on public.departments;
-- Existing authenticated read policy remains. Registrar mutations now go through the audited function below.

create or replace function public.department_management_overview() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not has_role('registrar') then raise exception 'forbidden: registrar only'; end if;
  return jsonb_build_object('departments',coalesce((
    select jsonb_agg(jsonb_build_object(
      'id',d.id,'name',d.name,'active',d.active,
      'programs',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'archived',p.archived_at is not null) order by p.archived_at nulls first,lower(p.name),p.name) from department_programs p where p.department_id=d.id),'[]'),
      'rooms',(select count(*) from rooms r where r.owner_department_id=d.id),
      'room_list',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'code',r.code,'name',r.name,'active',r.active) order by r.code) from rooms r where r.owner_department_id=d.id),'[]'),
      'accounts',(select count(*) from profiles p where p.department_id=d.id),
      'bookings',(select count(*) from bookings b where b.department_id=d.id),
      'schedule_imports',(select count(*) from schedule_imports si where si.department_id=d.id),
      'leadership_assignments',(case when d.head_id is null then 0 else 1 end)+(case when d.deputy_id is null then 0 else 1 end)
    ) order by d.active desc,d.name) from departments d
  ),'[]'));
end $$;

create or replace function public.manage_department_structure(
  p_action text,
  p_department uuid default null,
  p_program uuid default null,
  p_name text default null,
  p_target uuid default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  d departments%rowtype;
  p department_programs%rowtype;
  v_name text := regexp_replace(trim(coalesce(p_name,'')),'\s+',' ','g');
  v_rooms bigint; v_accounts bigint; v_bookings bigint; v_imports bigint; v_leadership int;
begin
  if not has_role('registrar') then raise exception 'forbidden: registrar only'; end if;
  if p_action not in ('add_department','rename_department','archive_department','restore_department','add_program','rename_program','move_program','archive_program','restore_program') then raise exception 'invalid department action'; end if;
  if p_action in ('add_department','rename_department','add_program','rename_program') and length(v_name) not between 1 and 80 then raise exception 'name must be 1 to 80 characters'; end if;

  if p_action='add_department' then
    if exists(select 1 from departments where lower(name)=lower(v_name)) then raise exception 'conflict: a department with that name already exists'; end if;
    insert into departments(name) values(v_name) returning * into d;
    perform audit('department_created','department',d.id,jsonb_build_object('name',d.name));
    return jsonb_build_object('ok',true,'id',d.id);
  elsif p_action in ('rename_department','archive_department','restore_department') then
    select * into d from departments where id=p_department for update;
    if not found then raise exception 'department not found'; end if;
    if p_action='rename_department' then
      if exists(select 1 from departments where lower(name)=lower(v_name) and id<>p_department) then raise exception 'conflict: a department with that name already exists'; end if;
      update departments set name=v_name where id=p_department;
      perform audit('department_renamed','department',p_department,jsonb_build_object('from',d.name,'to',v_name));
    elsif p_action='archive_department' then
      if not d.active then return jsonb_build_object('ok',true); end if;
      select count(*) into v_rooms from rooms where owner_department_id=p_department;
      select count(*) into v_accounts from profiles where department_id=p_department;
      select count(*) into v_bookings from bookings where department_id=p_department;
      select count(*) into v_imports from schedule_imports where department_id=p_department;
      v_leadership := (case when d.head_id is null then 0 else 1 end)+(case when d.deputy_id is null then 0 else 1 end);
      if v_rooms+v_leadership>0 then
        raise exception 'conflict: Reassign linked rooms and ask the Super Administrator to remove department leadership assignments before archiving';
      end if;
      update departments set active=false where id=p_department;
      perform audit('department_archived','department',p_department,jsonb_build_object('name',d.name,'retained_accounts',v_accounts,'retained_bookings',v_bookings,'retained_schedule_imports',v_imports));
    else
      if d.active then return jsonb_build_object('ok',true); end if;
      update departments set active=true where id=p_department;
      perform audit('department_restored','department',p_department,jsonb_build_object('name',d.name));
    end if;
    return jsonb_build_object('ok',true);
  else
    if p_action='add_program' then
      select * into d from departments where id=p_department and active for update;
      if not found then raise exception 'choose an active department'; end if;
      insert into department_programs(department_id,name) values(p_department,v_name) returning * into p;
      perform audit('program_created','department_program',p.id,jsonb_build_object('department',p_department,'name',p.name));
    else
      select * into p from department_programs where id=p_program for update;
      if not found then raise exception 'program not found'; end if;
      select * into d from departments where id=p.department_id for update;
      if p_action='rename_program' then
        if p.archived_at is not null then raise exception 'restore the program before renaming it'; end if;
        update department_programs set name=v_name,updated_at=now() where id=p_program;
        perform audit('program_renamed','department_program',p.id,jsonb_build_object('department',p.department_id,'from',p.name,'to',v_name));
      elsif p_action='move_program' then
        if p.archived_at is not null then raise exception 'restore the program before moving it'; end if;
        if p_target is null or p_target=p.department_id or not exists(select 1 from departments where id=p_target and active) then raise exception 'choose a different active department'; end if;
        update department_programs set department_id=p_target,updated_at=now() where id=p_program;
        perform audit('program_moved','department_program',p.id,jsonb_build_object('from_department',p.department_id,'to_department',p_target,'name',p.name));
      elsif p_action='archive_program' then
        if p.archived_at is null then
          update department_programs set archived_at=now(),updated_at=now() where id=p_program;
          perform audit('program_archived','department_program',p.id,jsonb_build_object('department',p.department_id,'name',p.name));
        end if;
      else
        if p.archived_at is not null then
          update department_programs set archived_at=null,updated_at=now() where id=p_program and exists(select 1 from departments where id=p.department_id and active);
          if not found then raise exception 'restore the department before its program'; end if;
          perform audit('program_restored','department_program',p.id,jsonb_build_object('department',p.department_id,'name',p.name));
        end if;
      end if;
    end if;
    return jsonb_build_object('ok',true);
  end if;
end $$;

create or replace function public.department_schedules(p_week_start date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_from timestamptz; v_to timestamptz;
begin
  if not has_role('registrar') then raise exception 'forbidden: registrar only'; end if;
  if p_week_start is null then raise exception 'invalid week'; end if;
  v_from := (p_week_start::timestamp at time zone 'Asia/Manila'); v_to := ((p_week_start + 7)::timestamp at time zone 'Asia/Manila');
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id',d.id,'name',d.name,'programs',d.programs,
      'head',(select full_name from profiles p where p.id=d.head_id),
      'rooms',(select count(*) from rooms r where r.active and r.owner_department_id=d.id),
      'last_import',(select max(created_at) from schedule_imports s where s.department_id=d.id and s.status='confirmed'),
      'classes_week',(select count(*) from bookings b where b.department_id=d.id and b.kind='class' and b.status in ('confirmed','pending') and lower(b.time_range)>=v_from and lower(b.time_range)<v_to),
      'classes_upcoming',(select count(*) from bookings b where b.department_id=d.id and b.kind='class' and b.status in ('confirmed','pending') and upper(b.time_range)>now()),
      'by_day',(select jsonb_agg(coalesce(c.n,0) order by g.i) from generate_series(0,6) g(i) left join (
        select ((extract(isodow from lower(b.time_range) at time zone 'Asia/Manila'))::int-1) as i,count(*) as n from bookings b
        where b.department_id=d.id and b.kind='class' and b.status in ('confirmed','pending') and lower(b.time_range)>=v_from and lower(b.time_range)<v_to group by 1
      ) c on c.i=g.i)
    ) order by d.name) from departments d where d.active), '[]');
end $$;

create or replace function public.registrar_dashboard() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not has_role('registrar') then raise exception 'forbidden: registrar only'; end if;
  return jsonb_build_object(
    'buildings',(select count(*) from buildings where active),'rooms',(select count(*) from rooms where active),'departments',(select count(*) from departments where active),
    'shared_rooms',(select count(*) from rooms where active and owner_department_id is null),
    'util_by_building',coalesce((select jsonb_agg(jsonb_build_object('name',b.name,'pct',util_pct((select coalesce(array_agg(r.id),'{}') from rooms r where r.building_id=b.id and r.active))) order by b.name) from buildings b where b.active),'[]'),
    'peak_hours',(select jsonb_agg(coalesce(c.n,0) order by h.hr) from generate_series(0,23) h(hr) left join (select extract(hour from lower(time_range) at time zone 'Asia/Manila')::int as hr,count(*) as n from bookings where status in ('confirmed','completed') and lower(time_range)>=now()-interval '30 days' group by 1) c on c.hr=h.hr),
    'least_used',coalesce((select jsonb_agg(x) from (select jsonb_build_object('name',r.name,'pct',util_pct(array[r.id])) as x from rooms r where r.active order by util_pct(array[r.id]),r.name limit 5) q),'[]'),
    'attention',jsonb_build_object('maintenance',(select count(*) from rooms where under_maintenance and active),'overdue_approvals',(select count(*) from approval_requests where decision is null and respond_by<now()),'shared_flags',(select count(*) from room_photos p join rooms r on r.id=p.room_id where r.owner_department_id is null and p.taken_at>=now()-interval '30 days' and coalesce(p.human_result,p.ai_result)='needs_attention'))
  );
end $$;

select public.lock_down_functions();
