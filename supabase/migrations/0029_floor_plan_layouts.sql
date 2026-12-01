create table if not exists floor_plan_layouts (
  floor_id uuid primary key references floors(id) on delete cascade,
  layout jsonb not null,
  published_at timestamptz not null default now(),
  published_by uuid not null references profiles(id)
);

create table if not exists floor_plan_drafts (
  floor_id uuid primary key references floors(id) on delete cascade,
  layout jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid not null references profiles(id)
);

alter table floor_plan_layouts enable row level security;
alter table floor_plan_drafts enable row level security;
revoke all on floor_plan_layouts, floor_plan_drafts from public, anon, authenticated;
grant select (floor_id, layout, published_at) on floor_plan_layouts to authenticated;
grant select (floor_id, layout, updated_at) on floor_plan_drafts to authenticated;
drop policy if exists floor_plan_published_read on floor_plan_layouts;
drop policy if exists floor_plan_draft_registrar on floor_plan_drafts;
create policy floor_plan_published_read on floor_plan_layouts for select to authenticated using (true);
create policy floor_plan_draft_registrar on floor_plan_drafts for select to authenticated using (has_role('registrar'));

create or replace function save_floor_plan_draft(p_floor uuid, p_layout jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  item jsonb;
  room_id uuid;
  item_id text;
  item_kind text;
  item_subtype text;
  x numeric;
  y numeric;
  w numeric;
  h numeric;
  rotation integer;
  seen uuid[] := '{}';
  seen_items text[] := '{}';
begin
  if not has_role('registrar') then raise exception 'forbidden: registrar only'; end if;
  if p_layout is null or jsonb_typeof(p_layout) <> 'array' or jsonb_array_length(p_layout) > 600 then
    raise exception 'Floor plan must be an array of at most 600 items';
  end if;
  if not exists (select 1 from floors where id = p_floor) then raise exception 'Floor not found'; end if;
  for item in select value from jsonb_array_elements(p_layout) loop
    if jsonb_typeof(item) <> 'object' then raise exception 'Invalid floor plan element'; end if;
    item_id := item->>'id'; item_kind := item->>'kind';
    if item_id is null or length(trim(item_id)) not between 1 and 80 or item_id = any(seen_items) then
      raise exception 'Floor plan element identifiers must be present and unique';
    end if;
    if item_kind is null or item_kind not in ('room', 'feature', 'wall', 'opening', 'furniture') then raise exception 'Unknown floor plan element type'; end if;
    if item_kind = 'opening' then
      begin
        room_id := (item->>'room_id')::uuid;
        x := (item->>'offset')::numeric;
        w := (item->>'span')::numeric;
      exception when others then raise exception 'Invalid door or window'; end;
      if item->>'opening' is null or item->>'opening' not in ('door', 'window') or item->>'side' not in ('north', 'east', 'south', 'west')
        or item->>'swing' not in ('left', 'right') or x < 0.1 or x > 0.9 or w < 20 or w > 200 then
        raise exception 'Door and window settings are outside allowed values';
      end if;
    else
      begin
        x := (item->>'x')::numeric; y := (item->>'y')::numeric;
        w := (item->>'w')::numeric; h := (item->>'h')::numeric;
        rotation := (item->>'rotation')::integer;
      exception when others then raise exception 'Invalid floor plan element geometry'; end;
      if x is null or y is null or w is null or h is null or rotation is null or rotation not in (0, 90) or x < 0 or y < 0 or x > 1000 or y > 600 then
        raise exception 'Floor plan element geometry is outside allowed values';
      end if;
      if item_kind = 'wall' then
        if w < 20 or w > 1000 or h <> 0 or (rotation = 0 and x + w > 1000) or (rotation = 90 and y + w > 600) then
          raise exception 'Wall must be a line inside the floor plan';
        end if;
      else
        if w < 10 or h < 10 or w > 1000 or h > 600 then raise exception 'Floor plan elements need a visible size'; end if;
        if rotation = 0 and (x + w > 1000 or y + h > 600) then raise exception 'Floor plan element must fit inside the floor plan'; end if;
        if item_kind = 'room' then
          begin room_id := (item->>'room_id')::uuid; exception when others then raise exception 'Invalid room identifier'; end;
          if room_id is null or room_id = any(seen) then raise exception 'A room can appear only once on a floor plan'; end if;
          if not exists (select 1 from rooms where id = room_id and floor_id = p_floor and active) then raise exception 'Only active rooms can appear on a floor plan'; end if;
          seen := array_append(seen, room_id);
        elsif item_kind = 'feature' then
          item_subtype := item->>'feature';
          if item_subtype is null or item_subtype not in ('corridor', 'stairs', 'entrance', 'elevator', 'restroom') then raise exception 'Unknown floor feature'; end if;
          if item_subtype = 'stairs' and item ? 'direction' and item->>'direction' not in ('up', 'down') then raise exception 'Stair direction must be up or down'; end if;
        elsif item_kind = 'furniture' then
          item_subtype := item->>'furniture';
          if item_subtype is null or item_subtype not in ('desk', 'chair', 'computer', 'teacher_table', 'whiteboard', 'aircon', 'server_rack') then raise exception 'Unknown furniture type'; end if;
          begin room_id := (item->>'room_id')::uuid; exception when others then raise exception 'Invalid furniture room identifier'; end;
          if not exists (select 1 from rooms where id = room_id and floor_id = p_floor and active) then raise exception 'Furniture must belong to an active room on the selected floor'; end if;
        end if;
      end if;
    end if;
    seen_items := array_append(seen_items, item_id);
  end loop;
  if exists (
    select 1 from jsonb_array_elements(p_layout) as element(value)
    where value->>'kind' = 'opening' and not ((value->>'room_id')::uuid = any(seen))
  ) or exists (
    select 1 from jsonb_array_elements(p_layout) as element(value)
    where value->>'kind' = 'furniture' and not ((value->>'room_id')::uuid = any(seen))
  ) then raise exception 'Doors, windows, and furniture must belong to a room placed in this plan'; end if;
  insert into floor_plan_drafts(floor_id, layout, updated_by)
    values (p_floor, p_layout, auth.uid())
    on conflict (floor_id) do update set layout = excluded.layout, updated_at = now(), updated_by = excluded.updated_by;
end $$;

create or replace function publish_floor_plan(p_floor uuid) returns void
language plpgsql security definer set search_path = public as $$
declare draft jsonb;
begin
  if not has_role('registrar') then raise exception 'forbidden: registrar only'; end if;
  select layout into draft from floor_plan_drafts where floor_id = p_floor;
  if not found then raise exception 'Save a draft before publishing'; end if;
  perform save_floor_plan_draft(p_floor, draft);
  if (select count(*) from jsonb_array_elements(draft) as item(value) where value->>'kind' = 'room')
    <> (select count(*) from rooms where floor_id = p_floor and active) then
    raise exception 'Place every room on this floor before publishing';
  end if;
  insert into floor_plan_layouts(floor_id, layout, published_by)
    values (p_floor, draft, auth.uid())
    on conflict (floor_id) do update set layout = excluded.layout, published_at = now(), published_by = excluded.published_by;
  perform audit('floor_plan_published', 'floor_plan', p_floor, jsonb_build_object('rooms', (select count(*) from rooms where floor_id = p_floor and active)));
end $$;

revoke all on function save_floor_plan_draft(uuid, jsonb), publish_floor_plan(uuid) from public, anon;
grant execute on function save_floor_plan_draft(uuid, jsonb), publish_floor_plan(uuid) to authenticated;
select public.lock_down_functions();
