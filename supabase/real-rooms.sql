-- GRANBY COLLEGES OF SCIENCE AND TECHNOLOGY: real buildings and rooms (Buildings A to D, 56 rooms). Run in the Supabase SQL editor.
-- Safe to run more than once: existing buildings and rooms (matched by name and room code) are left exactly as they are,
-- so the Registrar's later edits are never overwritten. Floors are created automatically from the floor number.
--
-- Capacity: every room starts at 55 (decision 2026-11-27); the Registrar can set exact figures in Buildings.
-- The Department Incharge is the room's designation: a room with a department is that department's room; a room with no
-- department (GA-302, GA-304, GC-303, GC-403, GD-201) is Not assigned, so it is not bookable and does not appear in search
-- until the Registrar designates it.
-- The demo Main Building and Annex rooms are switched off (not deleted, so past bookings stay intact).

-- Departments the rooms point at (adds any that are missing; never renames or deletes).
insert into departments(name) values
  ('College of Informatics and Computing Sciences'), ('College of Education'), ('College of Business and Accountancy'),
  ('College of Criminal Justice Education'), ('Junior High School'), ('Elementary'), ('Pre-elementary')
on conflict (name) do nothing;

insert into buildings(name, code, location, purpose) values
  ('Building A', 'A', '', 'academic'), ('Building B', 'B', '', 'academic'),
  ('Building C', 'C', '', 'academic'), ('Building D', 'D', '', 'academic')
on conflict (name) do nothing;

-- code = QR code, short_code = typed fallback (they must differ). Equipment is unknown, so it starts empty.
insert into rooms(code, short_code, name, building_id, floor, capacity, equipment, accessible, owner_department_id, room_type, designation)
select v.code, v.short_code, v.code || ' ' || v.label, b.id, v.floor, v.capacity, '{}'::text[], false, d.id, v.room_type,
       v.designation
from (values
  ('GA-302', 'A302', 'Biology laboratory', 'Building A', 3, 55, null::text, 'laboratory', 'unassigned'),
  ('GA-303', 'A303', 'Lecture room', 'Building A', 3, 55, 'College of Informatics and Computing Sciences', 'lecture_hall', 'department'),
  ('GA-304', 'A304', 'Chemistry laboratory', 'Building A', 3, 55, null::text, 'laboratory', 'unassigned'),
  ('GA-309', 'A309', 'Lecture room', 'Building A', 3, 55, 'College of Informatics and Computing Sciences', 'lecture_hall', 'department'),
  ('GA-310', 'A310', 'Computer laboratory 1 (GA Complab)', 'Building A', 3, 55, 'College of Informatics and Computing Sciences', 'computer_lab', 'department'),
  ('GA-401', 'A401', 'Lecture room', 'Building A', 4, 55, 'College of Informatics and Computing Sciences', 'lecture_hall', 'department'),
  ('GA-402', 'A402', 'Lecture room', 'Building A', 4, 55, 'College of Business and Accountancy', 'lecture_hall', 'department'),
  ('GA-403', 'A403', 'Lecture room', 'Building A', 4, 55, 'College of Informatics and Computing Sciences', 'lecture_hall', 'department'),
  ('GA-404', 'A404', 'Lecture room', 'Building A', 4, 55, 'College of Informatics and Computing Sciences', 'lecture_hall', 'department'),
  ('GA-407', 'A407', 'Lecture room', 'Building A', 4, 55, 'College of Informatics and Computing Sciences', 'lecture_hall', 'department'),
  ('GA-408', 'A408', 'Lecture room', 'Building A', 4, 55, 'College of Education', 'lecture_hall', 'department'),
  ('GB-201', 'B201', 'Lecture room', 'Building B', 2, 55, 'College of Business and Accountancy', 'lecture_hall', 'department'),
  ('GB-202', 'B202', 'Lecture room', 'Building B', 2, 55, 'College of Business and Accountancy', 'lecture_hall', 'department'),
  ('GB-301', 'B301', 'Lecture room', 'Building B', 3, 55, 'College of Business and Accountancy', 'lecture_hall', 'department'),
  ('GB-302', 'B302', 'Lecture room', 'Building B', 3, 55, 'College of Business and Accountancy', 'lecture_hall', 'department'),
  ('GB-401', 'B401', 'Lecture room', 'Building B', 4, 55, 'College of Business and Accountancy', 'lecture_hall', 'department'),
  ('GB-402', 'B402', 'Lecture room', 'Building B', 4, 55, 'College of Business and Accountancy', 'lecture_hall', 'department'),
  ('GC-101', 'C101', 'Classroom', 'Building C', 1, 55, 'Elementary', 'classroom', 'department'),
  ('GC-102', 'C102', 'Lecture room', 'Building C', 1, 55, 'College of Informatics and Computing Sciences', 'lecture_hall', 'department'),
  ('GC-103', 'C103', 'Classroom', 'Building C', 1, 55, 'Pre-elementary', 'classroom', 'department'),
  ('GC-106', 'C106', 'Classroom', 'Building C', 1, 55, 'Elementary', 'classroom', 'department'),
  ('GC-107', 'C107', 'Lecture room', 'Building C', 1, 55, 'College of Business and Accountancy', 'lecture_hall', 'department'),
  ('GC-201', 'C201', 'Classroom', 'Building C', 2, 55, 'Elementary', 'classroom', 'department'),
  ('GC-202', 'C202', 'Classroom', 'Building C', 2, 55, 'Junior High School', 'classroom', 'department'),
  ('GC-203', 'C203', 'Computer laboratory 2', 'Building C', 2, 55, 'Junior High School', 'computer_lab', 'department'),
  ('GC-206', 'C206', 'Classroom', 'Building C', 2, 55, 'Junior High School', 'classroom', 'department'),
  ('GC-207', 'C207', 'Classroom', 'Building C', 2, 55, 'Junior High School', 'classroom', 'department'),
  ('GC-301', 'C301', 'Classroom', 'Building C', 3, 55, 'College of Education', 'classroom', 'department'),
  ('GC-302', 'C302', 'Lecture room', 'Building C', 3, 55, 'Junior High School', 'lecture_hall', 'department'),
  ('GC-303', 'C303', 'Classroom', 'Building C', 3, 55, null::text, 'classroom', 'unassigned'),
  ('GC-306', 'C306', 'Classroom', 'Building C', 3, 55, 'Junior High School', 'classroom', 'department'),
  ('GC-307', 'C307', 'Classroom', 'Building C', 3, 55, 'College of Business and Accountancy', 'classroom', 'department'),
  ('GC-401', 'C401', 'Lecture room', 'Building C', 4, 55, 'College of Business and Accountancy', 'lecture_hall', 'department'),
  ('GC-402', 'C402', 'Lecture room', 'Building C', 4, 55, 'College of Business and Accountancy', 'lecture_hall', 'department'),
  ('GC-403', 'C403', 'Lecture room', 'Building C', 4, 55, null::text, 'lecture_hall', 'unassigned'),
  ('GC-406', 'C406', 'Lecture room', 'Building C', 4, 55, 'College of Education', 'lecture_hall', 'department'),
  ('GC-407', 'C407', 'Lecture room', 'Building C', 4, 55, 'College of Education', 'lecture_hall', 'department'),
  ('GD-101', 'D101', 'Lecture room', 'Building D', 1, 55, 'College of Criminal Justice Education', 'lecture_hall', 'department'),
  ('GD-105', 'D105', 'Lecture room', 'Building D', 1, 55, 'College of Criminal Justice Education', 'lecture_hall', 'department'),
  ('GD-201', 'D201', 'Speech laboratory', 'Building D', 2, 55, null::text, 'laboratory', 'unassigned'),
  ('GD-202', 'D202', 'Lecture room', 'Building D', 2, 55, 'College of Criminal Justice Education', 'lecture_hall', 'department'),
  ('GD-205', 'D205', 'Lecture room', 'Building D', 2, 55, 'College of Criminal Justice Education', 'lecture_hall', 'department'),
  ('GD-206', 'D206', 'Lecture room', 'Building D', 2, 55, 'College of Criminal Justice Education', 'lecture_hall', 'department'),
  ('GD-207', 'D207', 'Lecture room', 'Building D', 2, 55, 'College of Criminal Justice Education', 'lecture_hall', 'department'),
  ('GD-208', 'D208', 'Lecture room', 'Building D', 2, 55, 'College of Criminal Justice Education', 'lecture_hall', 'department'),
  ('GD-301', 'D301', 'Lecture room', 'Building D', 3, 55, 'College of Criminal Justice Education', 'lecture_hall', 'department'),
  ('GD-302', 'D302', 'Lecture room', 'Building D', 3, 55, 'College of Criminal Justice Education', 'lecture_hall', 'department'),
  ('GD-305', 'D305', 'Lecture room', 'Building D', 3, 55, 'College of Criminal Justice Education', 'lecture_hall', 'department'),
  ('GD-306', 'D306', 'Lecture room', 'Building D', 3, 55, 'College of Criminal Justice Education', 'lecture_hall', 'department'),
  ('GD-307', 'D307', 'Lecture room', 'Building D', 3, 55, 'College of Criminal Justice Education', 'lecture_hall', 'department'),
  ('GD-401', 'D401', 'Lecture room', 'Building D', 4, 55, 'College of Criminal Justice Education', 'lecture_hall', 'department'),
  ('GD-402', 'D402', 'Lecture room', 'Building D', 4, 55, 'College of Criminal Justice Education', 'lecture_hall', 'department'),
  ('GD-403', 'D403', 'Lecture room', 'Building D', 4, 55, 'College of Criminal Justice Education', 'lecture_hall', 'department'),
  ('GD-405', 'D405', 'Lecture room', 'Building D', 4, 55, 'College of Criminal Justice Education', 'lecture_hall', 'department'),
  ('GD-406', 'D406', 'Lecture room', 'Building D', 4, 55, 'College of Criminal Justice Education', 'lecture_hall', 'department'),
  ('GD-407', 'D407', 'Lecture room', 'Building D', 4, 55, 'College of Criminal Justice Education', 'lecture_hall', 'department')

) as v(code, short_code, label, building, floor, capacity, dept, room_type, designation)
join buildings b on b.name = v.building
left join departments d on d.name = v.dept
on conflict (code) do nothing;

-- Switch off the demo rooms. Setting status first lets the existing trigger notify owners of upcoming bookings in them.
update rooms set status = 'unavailable'
where active and building_id in (select id from buildings where name in ('Main Building', 'Annex')) and code not in ('ANNEX-COMPLAB', 'ANNEX-AVR');
update rooms set active = false
where building_id in (select id from buildings where name in ('Main Building', 'Annex')) and code not in ('ANNEX-COMPLAB', 'ANNEX-AVR');
update buildings set active = false where name in ('Main Building', 'Annex');

-- Check: expect 11, 6, 20 and 19 active rooms for Buildings A to D (56 in total).
select b.name as building, count(*) filter (where r.active) as active_rooms
from buildings b left join rooms r on r.building_id = b.id
where b.active group by b.name order by b.name;

-- Rooms used by the 1st semester 2026-2027 schedule (decision 2026-11-27): the Annex is a real building again. "GA Complab" is GA-310 (its name above carries it).
-- The Annex floor is not known yet, so the rooms start on the first floor; the Registrar can move them in Buildings.
update buildings set active = true, code = 'ANX', location = '', purpose = 'academic' where name = 'Annex';
insert into buildings(name, code, location, purpose) values ('Annex', 'ANX', '', 'academic') on conflict (name) do nothing;
insert into rooms(code, short_code, name, building_id, floor, capacity, equipment, accessible, owner_department_id, room_type, designation)
select v.code, v.short_code, v.label, b.id, v.floor, 55, '{}'::text[], false, d.id, v.room_type, 'department'
from (values
  ('ANNEX-COMPLAB', 'XCL', 'Annex Complab', 'Annex', 1, 'computer_lab'),
  ('ANNEX-AVR', 'XAVR', 'Annex AVR', 'Annex', 1, 'auditorium')
) as v(code, short_code, label, building, floor, room_type)
join buildings b on b.name = v.building
join departments d on d.name = 'College of Informatics and Computing Sciences'
on conflict (code) do nothing;
