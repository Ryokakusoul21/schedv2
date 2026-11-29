-- Approval rule (Stage 13 of the schedule import plan, decision 2026-11-27): an import with a saved review can be confirmed
-- only when every flagged question is answered. Enforced in the database, not the screen. confirm_schedule_import runs as one
-- transaction, so this refusal also rolls back every booking it made. The booking path itself (book_room) is unchanged.
-- Safe to run more than once. Paste into the Supabase SQL editor after 0021.

create or replace function import_must_be_answered() returns trigger
language plpgsql security definer set search_path = public as $$
declare open_n int;
begin
  if new.status = 'confirmed' and old.status = 'preview' then
    select count(*) into open_n from import_issues where import_id = new.id and status = 'open';
    if open_n > 0 then raise exception 'answer every flagged question before confirming (% still open)', open_n; end if;
    new.reviewed_at := coalesce(new.reviewed_at, now());
  end if;
  return new;
end $$;
revoke all on function import_must_be_answered() from public, anon, authenticated;

drop trigger if exists schedule_import_answered on schedule_imports;
create trigger schedule_import_answered before update of status on schedule_imports
  for each row execute function import_must_be_answered();
