-- Track account credential email outcomes without retaining recipient addresses in the analytics dataset.
alter table profiles add column email_status text check (email_status in ('success', 'pending', 'declined'));

create table account_email_deliveries (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  department_id uuid references departments(id) on delete set null,
  status text not null check (status in ('success', 'pending', 'declined')),
  provider text not null check (provider in ('resend', 'smtp', 'gmail', 'none')),
  provider_email_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index account_email_department_created on account_email_deliveries(department_id, created_at);
alter table account_email_deliveries enable row level security;
revoke all on account_email_deliveries from anon, authenticated;
grant all on account_email_deliveries to service_role;

create or replace function account_analytics() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not has_role('admin') then raise exception 'forbidden: admin only'; end if;
  return jsonb_build_object(
    'active', (select count(*) from profiles where active),
    'inactive', (select count(*) from profiles where not active),
    'awaiting_role', (select count(*) from profiles where active and cardinality(roles) = 0),
    'temporary_password', (select count(*) from profiles where active and must_change_password),
    'by_role', jsonb_build_object(
      'admin', (select count(*) from profiles where active and 'admin' = any (roles)),
      'registrar', (select count(*) from profiles where active and 'registrar' = any (roles)),
      'dept_head', (select count(*) from profiles where active and 'dept_head' = any (roles)),
      'faculty', (select count(*) from profiles where active and 'faculty' = any (roles))),
    'multi_role', (select count(*) from profiles where active and cardinality(roles) > 1),
    'departments_without_head', (select count(*) from departments where head_id is null),
    'email_delivery', (select jsonb_build_object(
      'success', count(*) filter (where status = 'success'),
      'pending', count(*) filter (where status = 'pending'),
      'declined', count(*) filter (where status = 'declined'),
      'total', count(*),
      'success_rate', case when count(*) = 0 then null else round(100.0 * count(*) filter (where status = 'success') / count(*))::int end,
      'by_department', coalesce((select jsonb_agg(jsonb_build_object('department', d.name, 'success', x.success, 'pending', x.pending, 'declined', x.declined, 'total', x.total,
        'success_rate', case when x.total = 0 then null else round(100.0 * x.success / x.total)::int end) order by d.name)
        from (select department_id, count(*) filter(where status='success') success, count(*) filter(where status='pending') pending,
          count(*) filter(where status='declined') declined, count(*) total from account_email_deliveries group by department_id) x
        join departments d on d.id=x.department_id), '[]')) from account_email_deliveries),
    'monthly', (select jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'),
        'new_accounts', (select count(*) from profiles p where date_trunc('month', p.created_at at time zone 'Asia/Manila') = m),
        'role_changes', (select count(*) from audit_log l where l.action = 'role_changed' and date_trunc('month', l.created_at at time zone 'Asia/Manila') = m)) order by m)
      from generate_series(date_trunc('month', now() at time zone 'Asia/Manila') - interval '11 months', date_trunc('month', now() at time zone 'Asia/Manila'), interval '1 month') g(m)));
end $$;

select lock_down_functions();
