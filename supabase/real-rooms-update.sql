-- Only needed if you already ran an EARLIER version of real-rooms.sql. Safe to run more than once.
-- Decision 2026-12-01: every room, including demo and inactive rooms, uses a capacity of 55.
update rooms set capacity = 55 where capacity is distinct from 55;

-- "GA Complab" in the schedule PDF is room GA-310; the name carries it so imports match it. A name the Registrar changed is left alone.
update rooms set name = 'GA-310 Computer laboratory 1 (GA Complab)'
where code = 'GA-310' and name = 'GA-310 Computer laboratory 1';

-- A blank Department Incharge means Not assigned: not bookable and not shown in search until the Registrar designates it.
-- Only rooms still marked Shared are changed, so a designation the Registrar set later is never undone.
update rooms set designation = 'unassigned', owner_department_id = null
where code in ('GA-302', 'GA-304', 'GC-303', 'GC-403', 'GD-201') and designation = 'shared';

select code, capacity, designation from rooms where code in ('GA-302', 'GA-304', 'GC-303', 'GC-403', 'GD-201', 'GD-407') order by code;
