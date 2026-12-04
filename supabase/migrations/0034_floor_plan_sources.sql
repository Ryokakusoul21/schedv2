alter table floor_plan_layouts add column if not exists source_image_path text;
alter table floor_plan_drafts add column if not exists source_image_path text;
grant select (source_image_path) on floor_plan_layouts to authenticated;
grant select (source_image_path) on floor_plan_drafts to authenticated;

do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    execute $q$ insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
      values ('floor-plans', 'floor-plans', false, 10485760, array['image/jpeg','image/png','image/webp']) on conflict (id) do nothing $q$;
    execute $q$ create policy rw_floor_plan_image_read on storage.objects for select to authenticated using (bucket_id = 'floor-plans') $q$;
    execute $q$ create policy rw_floor_plan_image_write on storage.objects for insert to authenticated with check (bucket_id = 'floor-plans' and public.has_role('registrar')) $q$;
    execute $q$ create policy rw_floor_plan_image_update on storage.objects for update to authenticated using (bucket_id = 'floor-plans' and public.has_role('registrar')) $q$;
    execute $q$ create policy rw_floor_plan_image_delete on storage.objects for delete to authenticated using (bucket_id = 'floor-plans' and public.has_role('registrar')) $q$;
  end if;
end $$;

drop function if exists save_floor_plan_draft(uuid, jsonb);
drop function if exists publish_floor_plan(uuid);

create function save_floor_plan_draft(p_floor uuid, p_layout jsonb, p_source_image_path text default null) returns void
language plpgsql security definer set search_path = public as $$
declare item jsonb; room_id uuid; item_id text; item_kind text; item_subtype text;
  x numeric; y numeric; w numeric; h numeric; rotation integer; seen uuid[] := '{}'; seen_items text[] := '{}';
begin
  if not has_role('registrar') then raise exception 'forbidden: registrar only'; end if;
  if p_layout is null or jsonb_typeof(p_layout) <> 'array' or jsonb_array_length(p_layout) > 600 then raise exception 'Floor plan must be an array of at most 600 items'; end if;
  if not exists (select 1 from floors where id = p_floor) then raise exception 'Floor not found'; end if;
  if p_source_image_path is not null and (length(p_source_image_path) > 500 or split_part(p_source_image_path, '/', 1) <> p_floor::text) then raise exception 'Invalid floor plan image'; end if;
  for item in select value from jsonb_array_elements(p_layout) loop
    if jsonb_typeof(item) <> 'object' then raise exception 'Invalid floor plan element'; end if;
    item_id := item->>'id'; item_kind := item->>'kind';
    if item_id is null or length(trim(item_id)) not between 1 and 80 or item_id = any(seen_items) then raise exception 'Floor plan element identifiers must be present and unique'; end if;
    if item_kind is null or item_kind not in ('room', 'feature', 'wall', 'opening', 'furniture') then raise exception 'Unknown floor plan element type'; end if;
    if item_kind = 'opening' then
      begin room_id := (item->>'room_id')::uuid; x := (item->>'offset')::numeric; w := (item->>'span')::numeric; exception when others then raise exception 'Invalid door or window'; end;
      if item->>'opening' not in ('door', 'window') or item->>'side' not in ('north', 'east', 'south', 'west') or item->>'swing' not in ('left', 'right') or x < .1 or x > .9 or w < 20 or w > 200 then raise exception 'Door and window settings are outside allowed values'; end if;
    else
      begin x := (item->>'x')::numeric; y := (item->>'y')::numeric; w := (item->>'w')::numeric; h := (item->>'h')::numeric; rotation := (item->>'rotation')::integer; exception when others then raise exception 'Invalid floor plan element geometry'; end;
      if x is null or y is null or w is null or h is null or rotation not in (0, 90) or x < 0 or y < 0 or x > 1000 or y > 600 then raise exception 'Floor plan element geometry is outside allowed values'; end if;
      if item_kind = 'wall' then
        if w < 20 or w > 1000 or h <> 0 or (rotation = 0 and x + w > 1000) or (rotation = 90 and y + w > 600) then raise exception 'Wall must be a line inside the floor plan'; end if;
      elsif w < 10 or h < 10 or w > 1000 or h > 600 or (rotation = 0 and (x + w > 1000 or y + h > 600)) then raise exception 'Floor plan element must fit inside the floor plan';
      elsif item_kind = 'room' then
        begin room_id := (item->>'room_id')::uuid; exception when others then raise exception 'Invalid room identifier'; end;
        if room_id is null or room_id = any(seen) or not exists (select 1 from rooms where id = room_id and floor_id = p_floor and active) then raise exception 'Only active floor rooms can appear once on a plan'; end if;
        seen := array_append(seen, room_id);
      elsif item_kind = 'feature' then
        item_subtype := item->>'feature'; if item_subtype not in ('corridor', 'stairs', 'entrance', 'elevator', 'restroom') then raise exception 'Unknown floor feature'; end if;
        if item_subtype = 'stairs' and item ? 'direction' and item->>'direction' not in ('up', 'down') then raise exception 'Stair direction must be up or down'; end if;
      elsif item_kind = 'furniture' then
        item_subtype := item->>'furniture'; if item_subtype not in ('desk', 'chair', 'computer', 'teacher_table', 'whiteboard', 'aircon', 'server_rack') then raise exception 'Unknown furniture type'; end if;
        begin room_id := (item->>'room_id')::uuid; exception when others then raise exception 'Invalid furniture room identifier'; end;
        if not exists (select 1 from rooms where id = room_id and floor_id = p_floor and active) then raise exception 'Furniture must belong to an active room'; end if;
      end if;
    end if;
    seen_items := array_append(seen_items, item_id);
  end loop;
  if exists (select 1 from jsonb_array_elements(p_layout) e(value) where value->>'kind' in ('opening','furniture') and not ((value->>'room_id')::uuid = any(seen))) then raise exception 'Doors, windows, and furniture must belong to a room placed in this plan'; end if;
  insert into floor_plan_drafts(floor_id, layout, source_image_path, updated_by) values (p_floor, p_layout, p_source_image_path, auth.uid())
    on conflict (floor_id) do update set layout=excluded.layout, source_image_path=excluded.source_image_path, updated_at=now(), updated_by=excluded.updated_by;
end $$;

create function publish_floor_plan(p_floor uuid) returns void
language plpgsql security definer set search_path = public as $$
declare draft jsonb; image_path text;
begin
  if not has_role('registrar') then raise exception 'forbidden: registrar only'; end if;
  select layout, source_image_path into draft, image_path from floor_plan_drafts where floor_id=p_floor;
  if not found then raise exception 'Save a draft before publishing'; end if;
  perform save_floor_plan_draft(p_floor, draft, image_path);
  if (select count(*) from jsonb_array_elements(draft) e(value) where value->>'kind'='room') <> (select count(*) from rooms where floor_id=p_floor and active) then raise exception 'Place every room on this floor before publishing'; end if;
  insert into floor_plan_layouts(floor_id, layout, source_image_path, published_by) values (p_floor, draft, image_path, auth.uid())
    on conflict (floor_id) do update set layout=excluded.layout, source_image_path=excluded.source_image_path, published_at=now(), published_by=excluded.published_by;
  perform audit('floor_plan_published', 'floor_plan', p_floor, jsonb_build_object('rooms', (select count(*) from rooms where floor_id=p_floor and active)));
end $$;
revoke all on function save_floor_plan_draft(uuid,jsonb,text), publish_floor_plan(uuid) from public, anon;
grant execute on function save_floor_plan_draft(uuid,jsonb,text), publish_floor_plan(uuid) to authenticated;

create or replace function lock_down_functions() returns void
language plpgsql as $$
declare f record;
  internal text[] := array[
    'notify', 'audit', 'util_pct', 'util_by_dow', 'no_show_pct', 'qr_token', 'rank_rooms', 'walk_in', 'record_photo',
    'ai_check_and_log', 'schedule_analyze', 'send_reminders', 'send_photo_reminders', 'release_no_shows', 'escalate_overdue',
    'photo_recipients', '_head_dept', '_safe_time', '_safe_int', '_safe_uuid', 'lock_down_functions',
    '_building_code', '_floor_name', 'import_norm', 'revoke_user_sessions'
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
