-- Groups college programs into four colleges (decision 2026-11-23). Run in the Supabase SQL editor after departments.sql.
-- Everything that points to an old department moves to its college, then the old department is deleted. Safe to run more than once.

begin;

insert into departments(name, programs) values
  ('College of Informatics and Computing Sciences', array['Information Technology', 'Computer Science']),
  ('College of Education', array['Secondary Education', 'Elementary Education']),
  ('College of Business and Accountancy', array['Business Administration', 'Accountancy', 'Tourism Management']),
  ('College of Criminal Justice Education', array['Criminology', 'Industrial Security Management'])
on conflict (name) do update set programs = excluded.programs where departments.programs = '{}';

create temp table merge_map on commit drop as
select o.id as old_id, n.id as new_id, o.head_id, o.deputy_id, m.rank
from (values
  ('Bachelor of Science in Computer Science',               'College of Informatics and Computing Sciences', 1),
  ('Bachelor of Science in Information Technology',         'College of Informatics and Computing Sciences', 2),
  ('Computer Science',                                      'College of Informatics and Computing Sciences', 3),
  ('Engineering',                                           'College of Informatics and Computing Sciences', 4),
  ('Bachelor of Secondary Education',                       'College of Education', 1),
  ('Bachelor of Elementary Education',                      'College of Education', 2),
  ('Education',                                             'College of Education', 3),
  ('Bachelor of Science in Business Administration',        'College of Business and Accountancy', 1),
  ('Bachelor of Science in Accountancy',                    'College of Business and Accountancy', 2),
  ('Bachelor of Science in Tourism Management',             'College of Business and Accountancy', 3),
  ('Bachelor of Science in Criminology',                    'College of Criminal Justice Education', 1),
  ('Bachelor of Science in Industrial Security Management', 'College of Criminal Justice Education', 2)
) m(old_name, new_name, rank)
join departments o on o.name = m.old_name
join departments n on n.name = m.new_name;

update profiles p         set department_id = m.new_id       from merge_map m where p.department_id = m.old_id;
update rooms r            set owner_department_id = m.new_id from merge_map m where r.owner_department_id = m.old_id;
update bookings b         set department_id = m.new_id       from merge_map m where b.department_id = m.old_id;
update schedule_imports s set department_id = m.new_id       from merge_map m where s.department_id = m.old_id;

-- The college keeps its own head and deputy; otherwise it takes the first old department's (by rank) that had one.
update departments d set head_id = h.head_id
from (select distinct on (new_id) new_id, head_id from merge_map where head_id is not null order by new_id, rank) h
where d.id = h.new_id and d.head_id is null;
update departments d set deputy_id = x.deputy_id
from (select distinct on (new_id) new_id, deputy_id from merge_map where deputy_id is not null order by new_id, rank) x
where d.id = x.new_id and d.deputy_id is null and x.deputy_id is distinct from d.head_id;

delete from departments d using merge_map m where d.id = m.old_id returning d.name as removed;

commit;
