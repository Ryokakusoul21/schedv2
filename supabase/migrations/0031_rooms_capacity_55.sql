-- The school uses a standard capacity of 55 for every room, including inactive rooms.
alter table public.rooms drop constraint if exists rooms_capacity_55;
update public.rooms set capacity = 55 where capacity is distinct from 55;

select
  count(*) as total_rooms,
  count(*) filter (where capacity = 55) as rooms_at_55,
  count(*) filter (where capacity <> 55) as rooms_not_55
from public.rooms;
