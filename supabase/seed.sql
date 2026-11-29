-- DEV / DEMO DATA ONLY. Skip this in production: the registrar adds the real buildings, rooms and calendar in the app.
-- Safe to run more than once (it skips anything that already exists). Run it in the Supabase SQL editor.
-- It creates no users: add people in Authentication, then give them roles (see bootstrap.sql and the Users screen).



insert into departments(name, programs) values
  ('College of Informatics and Computing Sciences', array['Information Technology', 'Computer Science']),
  ('College of Education', array['Secondary Education', 'Elementary Education']),
  ('College of Business and Accountancy', array['Business Administration', 'Accountancy', 'Tourism Management']),
  ('College of Criminal Justice Education', array['Criminology', 'Industrial Security Management']),
  ('Senior High School', array[
    'Science, Technology, Engineering and Mathematics',
    'Accountancy, Business and Management',
    'Humanities and Social Sciences',
    'General Academic Strand',
    'Information and Communications Technology',
    'Technical-Vocational-Livelihood']),
  ('Junior High School', '{}'),
  ('Elementary', '{}'),
  ('Pre-elementary', '{}')
on conflict (name) do update set programs = excluded.programs
  where departments.programs = '{}' and cardinality(excluded.programs) > 0;


insert into buildings(name, code, location, purpose) values
  ('Main Building', 'MAIN', 'Main campus, facing the quadrangle', 'academic'),
  ('Annex', 'ANX', 'Main campus, east wing', 'science_technology')
on conflict (name) do nothing;

-- Codes are upper-case and the typed short code differs from the QR code (both enforced by the database).
-- A NULL department means a Shared room (anyone books instantly); otherwise another department needs that head's approval.
-- (Floors are created automatically from the floor number. New rooms are UNASSIGNED unless designated: these are Shared or department rooms.)
insert into rooms(code, short_code, name, building_id, floor, capacity, equipment, accessible, owner_department_id, room_type, designation)
select v.code, v.short_code, v.name, b.id, v.floor, v.capacity, v.equipment::text[], v.accessible, d.id, v.room_type,
       case when d.id is null then 'shared' else 'department' end
from (values
  ('MAIN-101', 'M101', 'Room 101',          'Main Building', 1, 40,  '{projector,whiteboard}',           true,  null::text,            'classroom'),
  ('MAIN-102', 'M102', 'Room 102',          'Main Building', 1, 30,  '{whiteboard}',                     true,  null,                  'classroom'),
  ('MAIN-201', 'M201', 'Lecture Hall',      'Main Building', 2, 120, '{projector,microphone,air conditioning}', true, null,             'lecture_hall'),
  ('MAIN-202', 'M202', 'Computer Science Lab 1',          'Main Building', 2, 35,  '{projector,air conditioning}',     false, 'College of Informatics and Computing Sciences','computer_lab'),
  ('MAIN-203', 'M203', 'Computer Science Lab 2',          'Main Building', 2, 35,  '{projector,air conditioning}',     false, 'College of Informatics and Computing Sciences','computer_lab'),
  ('MAIN-204', 'M204', 'Education Room',    'Main Building', 2, 45,  '{projector,whiteboard}',           false, 'College of Education','classroom'),
  ('ANX-101',  'A101', 'Annex Room 1',      'Annex',         1, 25,  '{whiteboard}',                     true,  null,                  'classroom'),
  ('ANX-102',  'A102', 'Engineering Lab',   'Annex',         1, 30,  '{projector}',                      false, 'College of Informatics and Computing Sciences','laboratory'),
  ('ANX-201',  'A201', 'Conference Room',   'Annex',         2, 15,  '{projector,whiteboard,air conditioning}', true, null,              'conference_room')
) as v(code, short_code, name, building, floor, capacity, equipment, accessible, dept, room_type)
join buildings b on b.name = v.building
left join departments d on d.name = v.dept
on conflict (code) do nothing;

-- A 16-week demo semester starting this Monday (Asia/Manila), with exam week in week 15.
insert into academic_calendar(kind, label, start_date, end_date, level)
select 'semester', 'Demo semester', m, m + (16 * 7 - 1), 'college'
from (select date_trunc('week', now() at time zone 'Asia/Manila')::date as m) w
where not exists (select 1 from academic_calendar where label = 'Demo semester');

insert into academic_calendar(kind, label, start_date, end_date)
select 'exam_week', 'Demo exam week', m + (14 * 7), m + (14 * 7) + 5
from (select date_trunc('week', now() at time zone 'Asia/Manila')::date as m) w
where not exists (select 1 from academic_calendar where label = 'Demo exam week');
