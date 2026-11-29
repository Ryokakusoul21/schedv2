alter table public.buildings add column campus text check (campus in ('Granby Main','Annex'));
update public.buildings set campus = case
  when code = 'ANX' or name ~* '^Annex\y' then 'Annex'
  when code in ('A','B','C','D') or name ~* '^Building [A-D]$' then 'Granby Main'
end;

-- Room imports and seeds can create buildings after this migration.
create function public.assign_building_campus() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.campus is null then
    if new.code = 'ANX' or new.name ~* '^Annex\y' then new.campus := 'Annex';
    elsif new.code in ('A','B','C','D') or new.name ~* '^Building [A-D]$' then new.campus := 'Granby Main';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.assign_building_campus() from public, anon, authenticated;
create trigger assign_building_campus before insert on public.buildings
  for each row execute function public.assign_building_campus();

create table public.venue_bookings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id),
  campus text not null check (campus in ('Granby Main','Annex')),
  venue text not null check (venue in ('Court','Stage','Court and stage')),
  title text not null check (length(trim(title)) between 1 and 160),
  time_range tstzrange not null,
  cancelled boolean not null default false,
  constraint venue_court_overlap exclude using gist (campus with =, time_range with &&)
    where (not cancelled and venue in ('Court','Court and stage')),
  constraint venue_stage_overlap exclude using gist (campus with =, time_range with &&)
    where (not cancelled and venue in ('Stage','Court and stage'))
);
alter table public.venue_bookings enable row level security;
revoke all on public.venue_bookings from public, anon, authenticated;
grant select on public.venue_bookings to authenticated;
create policy venue_owner_read on public.venue_bookings for select to authenticated
  using (owner_id = auth.uid());

create function public.reserve_venue(p_campus text, p_venue text, p_start timestamptz, p_end timestamptz, p_title text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  reservation uuid;
  conflicting_constraint text;
begin
  if not can_book_now() then raise exception 'Booking requires an active staff account.'; end if;
  if p_start is null or p_end is null or not isfinite(p_start) or not isfinite(p_end)
    or p_start < now() or p_end <= p_start then raise exception 'Select a future start and a later end time.'; end if;
  insert into venue_bookings(owner_id,campus,venue,title,time_range)
    values(auth.uid(),p_campus,p_venue,trim(p_title),tstzrange(p_start,p_end,'[)'))
    returning id into reservation;
  return reservation;
exception when exclusion_violation then
  get stacked diagnostics conflicting_constraint = constraint_name;
  raise exception '% % is already booked during this time.', p_campus,
    case conflicting_constraint when 'venue_court_overlap' then 'Court' else 'Stage' end;
end;
$$;

create function public.cancel_venue_booking(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update venue_bookings set cancelled = true
    where id = p_id and owner_id = auth.uid() and upper(time_range) > now() and can_book_now();
  if not found then raise exception 'This reservation cannot be cancelled.'; end if;
end;
$$;
revoke all on function public.reserve_venue(text,text,timestamptz,timestamptz,text), public.cancel_venue_booking(uuid) from public, anon;
grant execute on function public.reserve_venue(text,text,timestamptz,timestamptz,text), public.cancel_venue_booking(uuid) to authenticated;
