-- DEV / TEST ONLY. Gives the test account superadmin@gsct.com every role so one login can use every screen
-- (switch workspaces in the app's top bar; sign in on the normal Sign in page). DELETE THIS ACCOUNT before real staff use the project: an Admin is meant to manage
-- accounts only, and a weak test password is not acceptable in production.
--
-- This file contains NO password. Create the user first, with a password of your choosing, in:
--   Supabase dashboard -> Authentication -> Users -> Add user -> Create new user  (tick "Auto Confirm User")
-- Run supabase/seed.sql first so the "College of Informatics and Computing Sciences" department exists. Safe to run more than once.

insert into public.profiles (id, full_name, email, roles, department_id)
select u.id, 'Super Admin', u.email, array['admin', 'registrar', 'dept_head', 'faculty']::public.app_role[], d.id
from auth.users u
left join public.departments d on d.name = 'College of Informatics and Computing Sciences'
where u.email = 'superadmin@gsct.com'
on conflict (id) do update
  set roles = excluded.roles, department_id = excluded.department_id, full_name = excluded.full_name, active = true;

-- Make this account head of College of Informatics and Computing Sciences (if it has none yet) so approval requests for its rooms have somewhere to go.
update public.departments
set head_id = (select id from public.profiles where email = 'superadmin@gsct.com')
where name = 'College of Informatics and Computing Sciences' and head_id is null
  and exists (select 1 from public.profiles where email = 'superadmin@gsct.com');
