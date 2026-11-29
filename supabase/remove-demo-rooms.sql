-- Deactivate the demo rooms (Main Building and Annex). Nothing is deleted, so past bookings stay intact.
-- Setting status to unavailable first lets the existing trigger notify owners of any upcoming bookings in these rooms.
update rooms set status = 'unavailable'
where active and building_id in (select id from buildings where name in ('Main Building', 'Annex'));
update rooms set active = false
where building_id in (select id from buildings where name in ('Main Building', 'Annex'));
update buildings set active = false where name in ('Main Building', 'Annex');

select b.name as building, count(*) filter (where r.active) as active_rooms
from buildings b left join rooms r on r.building_id = b.id group by b.name order by b.name;
