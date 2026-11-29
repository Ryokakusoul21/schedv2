-- Read-only: confirms migration 0017 is in place (each row should say true).
select 'avatar_path column' as item, exists (select 1 from information_schema.columns where table_name = 'profiles' and column_name = 'avatar_path') as ok
union all select 'avatar_path readable', has_column_privilege('authenticated', 'public.profiles', 'avatar_path', 'select')
union all select 'set_avatar function', exists (select 1 from pg_proc where proname = 'set_avatar')
union all select 'avatars bucket', exists (select 1 from storage.buckets where id = 'avatars')
union all select 'avatar policies (4)', (select count(*) from pg_policies where schemaname = 'storage' and policyname like 'rw_avatar_%') = 4;

-- Migration 0018 (self-service name edit): should say true.
select 'set_full_name function' as item, exists (select 1 from pg_proc where proname = 'set_full_name') as ok;
