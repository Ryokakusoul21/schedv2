-- Separate SMTP acceptance from delivery confirmation for account credential emails.
alter table profiles drop constraint profiles_email_status_check;
alter table account_email_deliveries drop constraint account_email_deliveries_status_check;

update profiles set email_status = case email_status
  when 'success' then 'delivered'
  when 'declined' then 'failed'
  when 'pending' then 'sent'
  else email_status end;
update account_email_deliveries set status = case status
  when 'success' then 'delivered'
  when 'declined' then 'failed'
  when 'pending' then 'sent'
  else status end;

alter table profiles add constraint profiles_email_status_check
  check (email_status in ('pending', 'sent', 'delivered', 'failed'));
alter table account_email_deliveries add constraint account_email_deliveries_status_check
  check (status in ('pending', 'sent', 'delivered', 'failed'));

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
      'delivered', count(*) filter (where status = 'delivered'),
      'sent', count(*) filter (where status = 'sent'),
      'pending', count(*) filter (where status = 'pending'),
      'failed', count(*) filter (where status = 'failed'),
      'total', count(*),
      'success_rate', case when count(*) = 0 then null else round(100.0 * count(*) filter (where status = 'delivered') / count(*))::int end,
      'by_department', coalesce((select jsonb_agg(jsonb_build_object('department', d.name, 'delivered', x.delivered, 'sent', x.sent, 'pending', x.pending, 'failed', x.failed, 'total', x.total,
        'success_rate', case when x.total = 0 then null else round(100.0 * x.delivered / x.total)::int end) order by d.name)
        from (select department_id, count(*) filter(where status='delivered') delivered, count(*) filter(where status='sent') sent,
          count(*) filter(where status='pending') pending, count(*) filter(where status='failed') failed, count(*) total
          from account_email_deliveries group by department_id) x
        join departments d on d.id=x.department_id), '[]')) from account_email_deliveries),
    'monthly', (select jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'),
        'new_accounts', (select count(*) from profiles p where date_trunc('month', p.created_at at time zone 'Asia/Manila') = m),
        'role_changes', (select count(*) from audit_log l where l.action = 'role_changed' and date_trunc('month', l.created_at at time zone 'Asia/Manila') = m)) order by m)
      from generate_series(date_trunc('month', now() at time zone 'Asia/Manila') - interval '11 months', date_trunc('month', now() at time zone 'Asia/Manila'), interval '1 month') g(m)));
end $$;

select lock_down_functions();
