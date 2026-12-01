-- Single-use password links. Only the SHA-256 of a token is stored; the server (service role) is the only reader.
create table password_reset_tokens (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  token_hash text not null unique,
  kind text not null check (kind in ('reset', 'setup')),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index password_reset_tokens_profile on password_reset_tokens(profile_id, created_at desc);
alter table password_reset_tokens enable row level security;
revoke all on password_reset_tokens from anon, authenticated;

-- Signs a person out everywhere after their password changes.
create or replace function revoke_user_sessions(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from auth.sessions where user_id = p_user;
end $$;
revoke all on function revoke_user_sessions(uuid) from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant all on password_reset_tokens to service_role;
    grant execute on function revoke_user_sessions(uuid) to service_role;
  end if;
end $$;

-- Keep revoke_user_sessions system-only when a later migration re-runs the lock-down (list copied from 0009 plus this function).
create or replace function lock_down_functions() returns void
language plpgsql as $$
declare
  f record;
  -- Callable only by the system. Trigger functions are added automatically below.
  internal text[] := array[
    'notify', 'audit', 'util_pct', 'util_by_dow', 'no_show_pct',
    'qr_token', 'rank_rooms', 'walk_in', 'record_photo', 'ai_check_and_log', 'schedule_analyze',
    'send_reminders', 'send_photo_reminders', 'release_no_shows', 'escalate_overdue',
    'photo_recipients', '_head_dept', '_safe_time', '_safe_int', '_safe_uuid', 'lock_down_functions',
    '_building_code', '_floor_name', 'revoke_user_sessions'
  ];
  has_anon boolean := exists (select 1 from pg_roles where rolname = 'anon');
  has_auth boolean := exists (select 1 from pg_roles where rolname = 'authenticated');
  has_service boolean := exists (select 1 from pg_roles where rolname = 'service_role');
begin
  for f in
    select p.oid::regprocedure as sig, p.proname, p.prorettype = 'trigger'::regtype as is_trigger
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')   -- leave extension functions alone
  loop
    execute format('revoke all on function %s from public', f.sig);
    if has_anon then execute format('revoke all on function %s from anon', f.sig); end if;
    if f.is_trigger or f.proname = any (internal) then
      if has_auth then execute format('revoke all on function %s from authenticated', f.sig); end if;
    elsif has_auth then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
    if has_service then execute format('grant execute on function %s to service_role', f.sig); end if;
  end loop;
end $$;

select lock_down_functions();
