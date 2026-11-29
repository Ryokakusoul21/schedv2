-- GRANBY COLLEGES OF SCIENCE AND TECHNOLOGY departments: four colleges plus basic education. Run in the Supabase SQL editor after migration 0014.
-- Safe to run more than once: adds missing departments only; never renames or deletes existing ones.
-- Programs (college programs, Senior High School strands) are filled in only if that department has none yet.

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
