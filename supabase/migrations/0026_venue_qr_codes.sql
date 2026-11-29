create table public.venue_qr_codes (
  venue_id text primary key references public.venues(id),
  prefix text not null unique,
  revision bigint not null default 1,
  token uuid not null unique default gen_random_uuid(),
  typed_code text generated always as ('V:' || prefix || revision::text) stored unique
);
insert into public.venue_qr_codes(venue_id,prefix) values
  ('granby-main-court','GMC'), ('granby-main-stage','GMS'),
  ('annex-b-court','ABC'), ('annex-b-stage','ABS');
alter table public.venue_qr_codes enable row level security;
revoke all on public.venue_qr_codes from public, anon, authenticated;
grant select on public.venue_qr_codes to authenticated;
create policy venue_qr_read on public.venue_qr_codes for select to authenticated using (true);

create function public.regenerate_venue_qr(p_venue text, p_old_token uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not has_role('registrar') then raise exception 'Only registrars can regenerate venue codes.'; end if;
  update venue_qr_codes set revision = revision + 1, token = gen_random_uuid()
    where venue_id = p_venue and token = p_old_token;
  if not found then raise exception 'The code has already changed. Review the current code.'; end if;
end;
$$;
revoke all on function public.regenerate_venue_qr(text,uuid) from public, anon;
grant execute on function public.regenerate_venue_qr(text,uuid) to authenticated;
