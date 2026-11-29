-- Import review foundation (Stage 1 of the schedule import accuracy plan, decision 2026-11-27).
-- Extends the existing schedule import instead of replacing it:
--   schedule_imports.extracted  raw cells exactly as read from the PDF (the left side of the side-by-side review)
--   schedule_imports.parsed     cleaned and matched rows (the right side; unchanged, still what confirm books)
--   import_issues               one row per flagged cell (red = failed a check, yellow = unsure)
--   import_aliases              confirmed "this text means that" answers from the head (the learning loop)
--   import_rules                plain-language rules the head confirmed, stored with their structured form
-- Booking still goes only through confirm_schedule_import -> book_room. Nothing here books a room.
-- Safe to run more than once. Paste into the Supabase SQL editor after 0019.

alter table schedule_imports add column if not exists extracted jsonb;
alter table schedule_imports add column if not exists file_name text;
alter table schedule_imports add column if not exists reviewed_at timestamptz;

-- Lowercase, NFKC-like cleanup used to compare names: titles, punctuation and repeated spaces removed.
create or replace function import_norm(p text) returns text language sql immutable as $$
  select nullif(trim(regexp_replace(regexp_replace(
           regexp_replace(lower(coalesce(p, '')), '\m(mr|ms|mrs|dr|engr|prof)\.?\s+', '', 'g'),
           '[^a-z0-9 ]+', ' ', 'g'), '\s+', ' ', 'g')), '')
$$;
revoke all on function import_norm(text) from public, anon, authenticated;

create table if not exists import_issues (
  id uuid primary key default gen_random_uuid(),
  import_id uuid not null references schedule_imports(id) on delete cascade,
  page int,
  cell_key text not null,                       -- e.g. "p4:thu:1000" (page, day, start)
  field text not null check (field in ('day','time','subject','room','instructor','section','capacity','other')),
  severity text not null check (severity in ('red','yellow')),
  code text not null check (code ~ '^[a-z_]{2,40}$'),
  message text not null check (length(message) <= 500),
  extracted_value text,
  imported_value text,
  suggestions jsonb not null default '[]' check (jsonb_typeof(suggestions) = 'array'),
  status text not null default 'open' check (status in ('open','resolved','dismissed')),
  resolution jsonb,
  resolved_by uuid references profiles(id),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (import_id, cell_key, field, code)
);
create index if not exists import_issues_open on import_issues(import_id) where status = 'open';

create table if not exists import_aliases (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references departments(id),
  kind text not null check (kind in ('room','subject','instructor')),
  alias text not null check (length(alias) between 1 and 200),
  alias_norm text not null,
  target text not null check (length(target) between 1 and 200),   -- room id, subject title or instructor name
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  unique (department_id, kind, alias_norm)
);

create table if not exists import_rules (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references departments(id),
  rule_text text not null check (length(rule_text) between 1 and 500),   -- what the head typed
  rule jsonb not null check (jsonb_typeof(rule) = 'object'),             -- the structured form they confirmed
  active boolean not null default true,
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table import_issues enable row level security;
alter table import_aliases enable row level security;
alter table import_rules enable row level security;

-- Issues: only the head who owns the import sees them. Writes go through the functions below.
drop policy if exists ii_owner_read on import_issues;
create policy ii_owner_read on import_issues for select to authenticated
  using (exists (select 1 from schedule_imports s where s.id = import_id and s.created_by = auth.uid()));

-- Aliases and rules: shared by heads of the same department; read-only here, written through functions.
drop policy if exists ia_dept_read on import_aliases;
create policy ia_dept_read on import_aliases for select to authenticated
  using (has_role('dept_head') and department_id = (select department_id from profiles where id = auth.uid()));
drop policy if exists ir_dept_read on import_rules;
create policy ir_dept_read on import_rules for select to authenticated
  using (has_role('dept_head') and department_id = (select department_id from profiles where id = auth.uid()));
revoke insert, update, delete on import_issues, import_aliases, import_rules from anon, authenticated;

-- Store what was read from the file and the issues found for it (replaces any earlier open issues).
create or replace function save_import_review(p_import uuid, p_extracted jsonb, p_file_name text, p_issues jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare d uuid := _head_dept(); n int;
begin
  if jsonb_typeof(p_issues) <> 'array' then raise exception 'issues must be a list'; end if;
  if jsonb_array_length(p_issues) > 2000 then raise exception 'too many issues'; end if;
  if pg_column_size(p_extracted) > 2000000 then raise exception 'extracted data is too large'; end if;
  update schedule_imports set extracted = p_extracted, file_name = left(p_file_name, 200)
   where id = p_import and created_by = auth.uid() and status = 'preview' and department_id = d;
  if not found then raise exception 'import not found or already finished'; end if;
  delete from import_issues where import_id = p_import and status = 'open';
  insert into import_issues(import_id, page, cell_key, field, severity, code, message, extracted_value, imported_value, suggestions)
  select p_import, _safe_int(i->>'page'), i->>'cell_key', i->>'field', i->>'severity', i->>'code', i->>'message',
         left(i->>'extracted_value', 500), left(i->>'imported_value', 500), coalesce(i->'suggestions', '[]')
    from jsonb_array_elements(p_issues) i
  on conflict (import_id, cell_key, field, code) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- The head answers one flagged cell. Optionally remembers the answer as an alias for future imports.
create or replace function resolve_import_issue(p_issue uuid, p_status text, p_resolution jsonb,
                                                p_alias_kind text default null, p_alias text default null, p_target text default null) returns void
language plpgsql security definer set search_path = public as $$
declare d uuid := _head_dept(); v import_issues;
begin
  if p_status not in ('resolved','dismissed') then raise exception 'status must be resolved or dismissed'; end if;
  select i.* into v from import_issues i join schedule_imports s on s.id = i.import_id
   where i.id = p_issue and s.created_by = auth.uid() and s.status = 'preview' for update of i;
  if not found then raise exception 'issue not found or import already finished'; end if;
  update import_issues set status = p_status, resolution = p_resolution, resolved_by = auth.uid(), resolved_at = now() where id = p_issue;
  if p_alias_kind is not null then
    if p_alias_kind not in ('room','subject','instructor') then raise exception 'invalid alias kind'; end if;
    if import_norm(p_alias) is null or coalesce(trim(p_target), '') = '' then raise exception 'alias and target are required'; end if;
    insert into import_aliases(department_id, kind, alias, alias_norm, target, created_by)
    values (d, p_alias_kind, trim(p_alias), import_norm(p_alias), trim(p_target), auth.uid())
    on conflict (department_id, kind, alias_norm) do update set target = excluded.target, alias = excluded.alias, created_by = excluded.created_by, created_at = now();
    perform audit('import_alias_saved', 'import_alias', null, jsonb_build_object('kind', p_alias_kind, 'alias', p_alias, 'target', p_target));
  end if;
  perform audit('import_issue_' || p_status, 'import_issue', p_issue, jsonb_build_object('import', v.import_id, 'resolution', p_resolution));
end $$;

-- Save, change or switch off a rule the head confirmed in the chat. Pass p_rule = null to switch it off.
create or replace function save_import_rule(p_id uuid, p_rule_text text, p_rule jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare d uuid := _head_dept(); rid uuid;
begin
  if p_id is null then
    if p_rule is null then raise exception 'rule is required'; end if;
    insert into import_rules(department_id, rule_text, rule, created_by) values (d, trim(p_rule_text), p_rule, auth.uid()) returning id into rid;
  elsif p_rule is null then
    update import_rules set active = false, updated_at = now() where id = p_id and department_id = d returning id into rid;
  else
    update import_rules set rule_text = trim(p_rule_text), rule = p_rule, active = true, updated_at = now() where id = p_id and department_id = d returning id into rid;
  end if;
  if rid is null then raise exception 'rule not found'; end if;
  perform audit(case when p_rule is null then 'import_rule_disabled' else 'import_rule_saved' end, 'import_rule', rid, jsonb_build_object('text', p_rule_text));
  return rid;
end $$;

revoke all on function save_import_review(uuid, jsonb, text, jsonb) from public, anon;
revoke all on function resolve_import_issue(uuid, text, jsonb, text, text, text) from public, anon;
revoke all on function save_import_rule(uuid, text, jsonb) from public, anon;
grant execute on function save_import_review(uuid, jsonb, text, jsonb) to authenticated;
grant execute on function resolve_import_issue(uuid, text, jsonb, text, text, text) to authenticated;
grant execute on function save_import_rule(uuid, text, jsonb) to authenticated;
