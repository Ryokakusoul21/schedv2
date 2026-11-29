-- FIRST ADMIN. Run ONCE in the Supabase SQL editor, after creating your first user under
-- Authentication -> Users -> Add user (tick "Auto Confirm User"). Edit the email and name below.
-- Everyone after that is added from the Users screen in the app (they get a temporary password and must choose their own).
-- You chose your own password above, so this first admin is not asked to change it.

insert into public.profiles (id, full_name, email, roles)
select id, 'Your Name', email, array['admin']::public.app_role[]
from auth.users
where email = 'you@your-school.edu'
on conflict (id) do update set roles = excluded.roles, active = true;

-- To TRY the other screens with one account while testing, give it every role instead (do NOT do this in production;
-- an Admin is meant to manage accounts only). Replace the roles line above with:
--   array['admin','registrar','dept_head','faculty']::public.app_role[]
-- Then use the workspace switcher in the app's top bar.
-- A Dept. Head also needs a department: set it with   update public.profiles set department_id = (select id from public.departments where name = 'College of Informatics and Computing Sciences') where email = 'you@your-school.edu';
