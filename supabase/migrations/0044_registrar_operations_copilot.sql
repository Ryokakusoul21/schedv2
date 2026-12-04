-- Registrar Operations Copilot: apply one explicitly reviewed facility or calendar change.
create or replace function registrar_apply_copilot_change(
  p_entity text,
  p_action text,
  p_id uuid,
  p_patch jsonb,
  p_expected jsonb default '{}'::jsonb
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_old jsonb;
  v_new jsonb;
  v_allowed text[];
  v_key text;
begin
  if not has_role('registrar') then raise exception 'forbidden: registrar access required'; end if;
  if p_action not in ('create','update') or p_patch is null or jsonb_typeof(p_patch) <> 'object' or p_patch = '{}'::jsonb or jsonb_typeof(p_expected) is distinct from 'object' then
    raise exception 'invalid copilot change';
  end if;

  v_allowed := case p_entity
    when 'building' then array['name','code','location','purpose','status','opens_at','closes_at','campus']
    when 'room' then array['code','name','building_id','floor_id','room_type','status','equipment','designation','owner_department_id']
    when 'calendar' then array['kind','label','start_date','end_date','level']
    else null end;
  if v_allowed is null then raise exception 'unsupported copilot record'; end if;
  for v_key in select jsonb_object_keys(p_patch) loop
    if not v_key = any(v_allowed) then raise exception 'unsupported field: %', v_key; end if;
    if p_action='update' and not (p_expected ? v_key) then raise exception 'preview values are required for every updated field'; end if;
  end loop;
  if p_action = 'create' and p_id is not null then raise exception 'invalid create request'; end if;
  if p_action = 'update' and p_id is null then raise exception 'invalid update request'; end if;

  if p_entity = 'building' then
    if p_action = 'create' then
      insert into buildings(name,code,location,purpose,status,opens_at,closes_at,campus)
      values (p_patch->>'name', nullif(p_patch->>'code',''), coalesce(p_patch->>'location',''), coalesce(p_patch->>'purpose','academic'), coalesce(p_patch->>'status','operational'), coalesce((p_patch->>'opens_at')::time,'07:00'), coalesce((p_patch->>'closes_at')::time,'19:00'), p_patch->>'campus') returning to_jsonb(buildings.*) into v_new;
      perform audit('registrar_copilot_building_created','building',(v_new->>'id')::uuid,jsonb_build_object('after',v_new));
    else
      select to_jsonb(b) into v_old from buildings b where b.id=p_id for update;
      if v_old is null then raise exception 'building no longer exists'; end if;
      for v_key in select jsonb_object_keys(p_expected) loop
        if v_old->v_key is distinct from p_expected->v_key then raise exception 'conflict: building changed since preview'; end if;
      end loop;
      update buildings b set
        name=coalesce(p_patch->>'name',b.name), code=coalesce(p_patch->>'code',b.code), location=coalesce(p_patch->>'location',b.location),
        purpose=coalesce(p_patch->>'purpose',b.purpose), status=coalesce(p_patch->>'status',b.status),
        opens_at=coalesce((p_patch->>'opens_at')::time,b.opens_at), closes_at=coalesce((p_patch->>'closes_at')::time,b.closes_at), campus=coalesce(p_patch->>'campus',b.campus)
      where b.id=p_id returning to_jsonb(b.*) into v_new;
      perform audit('registrar_copilot_building_updated','building',p_id,jsonb_build_object('before',v_old,'after',v_new));
    end if;
  elsif p_entity = 'room' then
    if p_action = 'create' then
      if not (p_patch ? 'code' and p_patch ? 'name' and p_patch ? 'building_id' and p_patch ? 'floor_id') then raise exception 'room code, name, building and floor are required'; end if;
      insert into rooms(code,name,building_id,floor_id,capacity,room_type,status,equipment,designation,owner_department_id)
      values (p_patch->>'code',p_patch->>'name',(p_patch->>'building_id')::uuid,(p_patch->>'floor_id')::uuid,55,coalesce(p_patch->>'room_type','classroom'),coalesce(p_patch->>'status','available'),coalesce(array(select jsonb_array_elements_text(p_patch->'equipment')), '{}'),coalesce(p_patch->>'designation','unassigned'),nullif(p_patch->>'owner_department_id','')::uuid) returning to_jsonb(rooms.*) into v_new;
      perform audit('registrar_copilot_room_created','room',(v_new->>'id')::uuid,jsonb_build_object('after',v_new-'qr_secret'));
    else
      select to_jsonb(r) into v_old from rooms r where r.id=p_id for update;
      if v_old is null then raise exception 'room no longer exists'; end if;
      for v_key in select jsonb_object_keys(p_expected) loop
        if v_old->v_key is distinct from p_expected->v_key then raise exception 'conflict: room changed since preview'; end if;
      end loop;
      update rooms r set
        code=coalesce(p_patch->>'code',r.code), name=coalesce(p_patch->>'name',r.name), building_id=coalesce((p_patch->>'building_id')::uuid,r.building_id),
        floor_id=coalesce((p_patch->>'floor_id')::uuid,r.floor_id), room_type=coalesce(p_patch->>'room_type',r.room_type), status=coalesce(p_patch->>'status',r.status),
        equipment=case when p_patch ? 'equipment' then array(select jsonb_array_elements_text(p_patch->'equipment')) else r.equipment end,
        designation=coalesce(p_patch->>'designation',r.designation), owner_department_id=case when p_patch ? 'owner_department_id' then nullif(p_patch->>'owner_department_id','')::uuid else r.owner_department_id end
      where r.id=p_id returning to_jsonb(r.*) into v_new;
      perform audit('registrar_copilot_room_updated','room',p_id,jsonb_build_object('before',v_old-'qr_secret','after',v_new-'qr_secret'));
    end if;
  else
    if p_action = 'create' then
      insert into academic_calendar(kind,label,start_date,end_date,level)
      values (coalesce(p_patch->>'kind','semester'),p_patch->>'label',(p_patch->>'start_date')::date,(p_patch->>'end_date')::date,(p_patch->>'level')::academic_level) returning to_jsonb(academic_calendar.*) into v_new;
      perform audit('registrar_copilot_calendar_created','academic_calendar',(v_new->>'id')::uuid,jsonb_build_object('after',v_new));
    else
      select to_jsonb(c) into v_old from academic_calendar c where c.id=p_id for update;
      if v_old is null then raise exception 'calendar entry no longer exists'; end if;
      for v_key in select jsonb_object_keys(p_expected) loop
        if v_old->v_key is distinct from p_expected->v_key then raise exception 'conflict: calendar entry changed since preview'; end if;
      end loop;
      update academic_calendar c set kind=coalesce(p_patch->>'kind',c.kind), label=coalesce(p_patch->>'label',c.label),
        start_date=coalesce((p_patch->>'start_date')::date,c.start_date), end_date=coalesce((p_patch->>'end_date')::date,c.end_date), level=case when p_patch ? 'level' then nullif(p_patch->>'level','')::academic_level else c.level end
      where c.id=p_id returning to_jsonb(c.*) into v_new;
      perform audit('registrar_copilot_calendar_updated','academic_calendar',p_id,jsonb_build_object('before',v_old,'after',v_new));
    end if;
  end if;
  if p_entity='room' then return v_new-'qr_secret'; end if;
  return v_new;
end $$;

select public.lock_down_functions();
