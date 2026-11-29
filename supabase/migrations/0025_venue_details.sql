create table public.venues (
  id text primary key,
  campus text not null,
  kind text not null,
  status text not null default 'Operational' check (status in ('Operational','Under maintenance','Closed')),
  location text not null default '', capacity text not null default '', dimensions text not null default '',
  equipment text not null default '', setup text not null default '', combined_note text not null default '',
  photo text check (photo like 'data:image/jpeg;base64,%' and length(photo) <= 800000),
  unique(campus, kind)
);
insert into public.venues(id,campus,kind) values
  ('granby-main-court','Granby Main','Court'), ('granby-main-stage','Granby Main','Stage'),
  ('annex-b-court','Annex B','Court'), ('annex-b-stage','Annex B','Stage');
alter table public.venues enable row level security;
revoke all on public.venues from public, anon, authenticated;
grant select on public.venues to authenticated;
grant update(status,location,capacity,dimensions,equipment,setup,combined_note,photo) on public.venues to authenticated;
create policy venue_read on public.venues for select to authenticated using (true);
create policy venue_manage on public.venues for update to authenticated
  using (public.has_role('registrar')) with check (public.has_role('registrar'));

-- Lock the facilities until the reservation commits so closure and reservation serialize.
create function public.check_venue_status() returns trigger language plpgsql
security definer set search_path = public as $$
declare facility venues;
begin
  for facility in select * from venues where campus = new.campus
    and (kind = new.venue or new.venue = 'Court and stage') order by id for share loop
    if facility.status <> 'Operational' then
      raise exception '% % is %.', facility.campus, facility.kind, lower(facility.status);
    end if;
  end loop;
  return new;
end;
$$;
revoke all on function public.check_venue_status() from public, anon, authenticated;
create trigger venue_open before insert on public.venue_bookings for each row execute function public.check_venue_status();

create function public.venue_day(p_campus text, p_date date)
returns table(venue text, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = public as $$
  with bounds as (
    select p_date::timestamp at time zone 'Asia/Manila' as lo,
           (p_date + 1)::timestamp at time zone 'Asia/Manila' as hi
  )
  select b.venue, greatest(lower(b.time_range),lo), least(upper(b.time_range),hi)
    from venue_bookings b cross join bounds
   where b.campus = p_campus and not b.cancelled and p_date is not null
     and b.time_range && tstzrange(lo,hi,'[)')
   order by lower(b.time_range)
$$;
revoke all on function public.venue_day(text,date) from public, anon;
grant execute on function public.venue_day(text,date) to authenticated;
