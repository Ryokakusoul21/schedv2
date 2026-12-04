-- Let a Head of Department read the reviewed source rows for the term PDF.
create or replace function validate_section_schedule_rows() returns trigger
language plpgsql set search_path = public as $$
declare item jsonb; units text; students text;
begin
  if jsonb_typeof(new.parsed) = 'array' then
    for item in select value from jsonb_array_elements(new.parsed) loop
      if length(coalesce(item->>'course_code','')) > 40 or length(coalesce(item->>'section','')) > 40
        or length(coalesce(item->>'program','')) > 120 or length(coalesce(item->>'year','')) > 40
        or length(coalesce(item->>'adviser','')) > 120 or length(coalesce(item->>'subject','')) > 120
        or length(coalesce(item->>'instructor','')) > 100 then raise exception 'Schedule labels exceed the allowed length'; end if;
      units := nullif(item->>'units','');
      if units is not null then
        if units !~ '^\d{1,2}(\.\d{1,2})?$' then raise exception 'Units must be a number from 0 to 99'; end if;
        if units::numeric > 99 then raise exception 'Units must be a number from 0 to 99'; end if;
      end if;
      students := nullif(item->>'student_count','');
      if students is not null then
        if students !~ '^\d{1,3}$' then raise exception 'Student count must be a whole number from 0 to 999'; end if;
        if students::integer > 999 then raise exception 'Student count must be a whole number from 0 to 999'; end if;
      end if;
    end loop;
  end if;
  return new;
end $$;
revoke all on function validate_section_schedule_rows() from public, anon, authenticated;
drop trigger if exists schedule_section_metadata_valid on schedule_imports;
create trigger schedule_section_metadata_valid before insert or update of parsed on schedule_imports
for each row execute function validate_section_schedule_rows();

create or replace function department_section_schedules(p_semester uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d uuid := _head_dept();
begin
  if d is null or p_semester is null or not exists (select 1 from academic_calendar where id = p_semester and kind = 'semester') then
    raise exception 'choose a semester from the academic calendar';
  end if;
  -- Recombine rows held for correction with the confirmed source import for a complete schedule PDF.
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', s.id,
      'created_at', s.created_at,
      'parsed', s.parsed || coalesce((
        select jsonb_agg(held_row.value order by held_row.ordinality)
        from schedule_imports h
        cross join lateral jsonb_array_elements(h.parsed) with ordinality as held_row(value, ordinality)
        where h.held_from = s.id and h.status = 'preview'
      ), '[]'::jsonb)
    ) order by s.created_at desc)
    from schedule_imports s
    where s.department_id = d and s.semester_id = p_semester and s.status = 'confirmed'
  ), '[]'::jsonb);
end $$;

revoke all on function department_section_schedules(uuid) from public, anon;
grant execute on function department_section_schedules(uuid) to authenticated;
select public.lock_down_functions();
