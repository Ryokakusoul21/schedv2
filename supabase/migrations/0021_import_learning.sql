-- Learning loop (Stage 12 of the schedule import plan, decision 2026-11-27): heads can correct or forget saved answers.
-- Aliases and rules stay read-only through RLS; these functions are the only way to change them, and every change is audited.
-- Safe to run more than once. Paste into the Supabase SQL editor after 0020.

-- Point a saved alias at a different room, subject or instructor.
create or replace function update_import_alias(p_id uuid, p_target text) returns void
language plpgsql security definer set search_path = public as $$
declare d uuid := _head_dept(); v import_aliases;
begin
  if coalesce(trim(p_target), '') = '' or length(p_target) > 200 then raise exception 'choose what it should mean'; end if;
  update import_aliases set target = trim(p_target), created_by = auth.uid(), created_at = now() where id = p_id and department_id = d returning * into v;
  if v.id is null then raise exception 'saved answer not found'; end if;
  perform audit('import_alias_updated', 'import_alias', p_id, jsonb_build_object('kind', v.kind, 'alias', v.alias, 'target', v.target));
end $$;

-- Forget a saved alias; the next import asks the question again.
create or replace function delete_import_alias(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare d uuid := _head_dept(); v import_aliases;
begin
  delete from import_aliases where id = p_id and department_id = d returning * into v;
  if v.id is null then raise exception 'saved answer not found'; end if;
  perform audit('import_alias_deleted', 'import_alias', p_id, jsonb_build_object('kind', v.kind, 'alias', v.alias, 'target', v.target));
end $$;

revoke all on function update_import_alias(uuid, text) from public, anon;
revoke all on function delete_import_alias(uuid) from public, anon;
grant execute on function update_import_alias(uuid, text) to authenticated;
grant execute on function delete_import_alias(uuid) to authenticated;
