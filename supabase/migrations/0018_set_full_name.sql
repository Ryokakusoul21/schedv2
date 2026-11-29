-- Self-service name edit (decision 2026-11-26). Users cannot update profiles directly (prof_admin), so this sets only their own name.
create or replace function set_full_name(p_name text) returns void
language plpgsql security definer set search_path = public as $$
declare v text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if char_length(v) < 2 or char_length(v) > 80 then raise exception 'Use 2 to 80 characters for your name.'; end if;
  update profiles set full_name = v where id = auth.uid();
end $$;

select lock_down_functions();
