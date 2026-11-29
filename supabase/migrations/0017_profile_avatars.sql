-- Profile pictures (decision 2026-11-26): each user uploads, replaces or removes their own photo. Safe to re-run.
alter table profiles add column if not exists avatar_path text;
-- profiles is readable column by column (0007), so the new column needs its own grant.
grant select (avatar_path) on profiles to authenticated;

-- Users cannot update profiles directly (prof_admin), so this only sets their own avatar path inside their own folder.
create or replace function set_avatar(p_path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_path is not null and p_path !~ ('^' || auth.uid()::text || '/[0-9]+\.jpg$') then raise exception 'invalid avatar path'; end if;
  update profiles set avatar_path = p_path where id = auth.uid();
end $$;

do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    execute $q$ insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
      values ('avatars', 'avatars', false, 2097152, array['image/jpeg']) on conflict (id) do nothing $q$;
    execute $q$ drop policy if exists rw_avatar_read on storage.objects $q$;
    execute $q$ create policy rw_avatar_read on storage.objects for select to authenticated using (bucket_id = 'avatars') $q$;
    execute $q$ drop policy if exists rw_avatar_write on storage.objects $q$;
    execute $q$ create policy rw_avatar_write on storage.objects for insert to authenticated with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text) $q$;
    execute $q$ drop policy if exists rw_avatar_update on storage.objects $q$;
    execute $q$ create policy rw_avatar_update on storage.objects for update to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text) $q$;
    execute $q$ drop policy if exists rw_avatar_delete on storage.objects $q$;
    execute $q$ create policy rw_avatar_delete on storage.objects for delete to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text) $q$;
  end if;
end $$;

select lock_down_functions();
