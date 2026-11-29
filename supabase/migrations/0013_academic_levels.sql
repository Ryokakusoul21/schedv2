-- 0013: Academic levels for academic-year terms (decision 2026-11-22).
-- Each term belongs to one level; holidays apply to every level (level is null).
create type academic_level as enum ('college', 'senior_high', 'junior_high', 'elementary', 'pre_elementary');

alter table academic_calendar add column level academic_level;

-- Existing terms were College semesters.
update academic_calendar set level = 'college' where kind = 'semester' and level is null;

-- Terms must name a level; holidays and exam weeks apply to every level.
alter table academic_calendar add constraint academic_calendar_level_check
  check ((kind = 'semester') = (level is not null));

select lock_down_functions();
