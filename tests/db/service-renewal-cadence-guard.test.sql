\set ON_ERROR_STOP on
-- Fresh synthetic local/CI database only.
create role authenticated;
create role anon;
create schema auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth, public to authenticated, anon;
\ir ../../supabase/migrations/0001_init.sql
grant select, insert, update, delete on all tables in schema public to authenticated;
\ir ../../supabase/migrations/0010_restore_virtual_office_rates.sql
\ir ../../supabase/migrations/0011_website_assistant_pilot.sql
\ir ../../supabase/migrations/0012_mailbox_subscription_activation_guard.sql
\ir ../../supabase/migrations/0013_service_renewal_cadence_guard.sql

begin;
insert into public.tenants(id,slug,name) values
 ('ab000000-0000-0000-0000-000000000001','test-alpha','Alpha'),
 ('ab000000-0000-0000-0000-000000000002','test-beta','Beta');
insert into auth.users(id,email,raw_user_meta_data) values
 ('ac000000-0000-0000-0000-000000000001','alpha@invalid.example','{"tenant_id":"ab000000-0000-0000-0000-000000000001"}'),
 ('ac000000-0000-0000-0000-000000000002','beta@invalid.example','{"tenant_id":"ab000000-0000-0000-0000-000000000002"}'),
 ('ac000000-0000-0000-0000-000000000003','staff@invalid.example','{"tenant_id":"ab000000-0000-0000-0000-000000000001"}');
update public.profiles set role='admin' where id='ac000000-0000-0000-0000-000000000003';
insert into public.services(id,tenant_id,name,slug,category,base_price_cents,interval) values
 ('ad000000-0000-0000-0000-000000000001','ab000000-0000-0000-0000-000000000001','Annual','annual','marketing_assistant',49900,'year'),
 ('ad000000-0000-0000-0000-000000000002','ab000000-0000-0000-0000-000000000001','Monthly','monthly','marketing_assistant',4900,'month'),
 ('ad000000-0000-0000-0000-000000000003','ab000000-0000-0000-0000-000000000001','One time','one-time','web_platform',9900,null),
 ('ad000000-0000-0000-0000-000000000004','ab000000-0000-0000-0000-000000000002','Foreign','foreign','marketing_assistant',4900,'month');
insert into public.service_orders(id,tenant_id,user_id,service_id,status) values
 ('ae000000-0000-0000-0000-000000000001','ab000000-0000-0000-0000-000000000001','ac000000-0000-0000-0000-000000000001','ad000000-0000-0000-0000-000000000001','active'),
 ('ae000000-0000-0000-0000-000000000002','ab000000-0000-0000-0000-000000000001','ac000000-0000-0000-0000-000000000001','ad000000-0000-0000-0000-000000000001','active'),
 ('ae000000-0000-0000-0000-000000000003','ab000000-0000-0000-0000-000000000001','ac000000-0000-0000-0000-000000000001','ad000000-0000-0000-0000-000000000002','active'),
 ('ae000000-0000-0000-0000-000000000004','ab000000-0000-0000-0000-000000000001','ac000000-0000-0000-0000-000000000001','ad000000-0000-0000-0000-000000000002','active'),
 ('ae000000-0000-0000-0000-000000000005','ab000000-0000-0000-0000-000000000001','ac000000-0000-0000-0000-000000000001','ad000000-0000-0000-0000-000000000003','active'),
 ('ae000000-0000-0000-0000-000000000006','ab000000-0000-0000-0000-000000000001','ac000000-0000-0000-0000-000000000001','ad000000-0000-0000-0000-000000000004','active'),
 ('ae000000-0000-0000-0000-000000000007','ab000000-0000-0000-0000-000000000001','ac000000-0000-0000-0000-000000000001','ad000000-0000-0000-0000-000000000002','active');
insert into public.invoices(tenant_id,user_id,reference,description,amount_cents,related_type,related_id,created_at)
select 'ab000000-0000-0000-0000-000000000001','ac000000-0000-0000-0000-000000000001',ref,'Initial purchase',price,'service_order',id::uuid,billed
from (values
 ('annual-early',49900,'ae000000-0000-0000-0000-000000000001',now()-interval '30 days'),
 ('annual-due',49900,'ae000000-0000-0000-0000-000000000002',now()-interval '1 year'),
 ('monthly-early',4900,'ae000000-0000-0000-0000-000000000003',now()-interval '27 days'),
 ('monthly-due',4900,'ae000000-0000-0000-0000-000000000004',now()-interval '28 days'),
 ('monthly-manual',4900,'ae000000-0000-0000-0000-000000000007',now()-interval '28 days')
) as v(ref,price,id,billed);

-- Manual producer can bill a due renewal before cron runs.
set local role authenticated;
select set_config('request.jwt.claim.sub','ac000000-0000-0000-0000-000000000003',true);
insert into public.invoices(tenant_id,user_id,reference,description,amount_cents,related_type,related_id)
 values (public.current_tenant_id(),'ac000000-0000-0000-0000-000000000001','staff-manual','Service — Monthly (recurring)',4900,'service_order','ae000000-0000-0000-0000-000000000007');
reset role;

-- Scheduled job can run twice without double billing; not due annual remains untouched.
select public.generate_due_invoices();
select public.generate_due_invoices();

do $$
begin
  if (select count(*) from public.invoices where related_id='ae000000-0000-0000-0000-000000000001') <> 1 then raise exception 'Annual billed prematurely'; end if;
  if (select count(*) from public.invoices where related_id='ae000000-0000-0000-0000-000000000002') <> 2 then raise exception 'Annual due invoice missing or duplicated'; end if;
  if (select count(*) from public.invoices where related_id='ae000000-0000-0000-0000-000000000003') <> 1 then raise exception 'Monthly billed prematurely'; end if;
  if (select count(*) from public.invoices where related_id='ae000000-0000-0000-0000-000000000004') <> 2 then raise exception 'Monthly due invoice missing or duplicated'; end if;
  if (select count(*) from public.invoices where related_id='ae000000-0000-0000-0000-000000000007') <> 2 or not exists (select 1 from public.invoices where reference='staff-manual') then raise exception 'Manual due invoice missing or duplicated by cron'; end if;
  if exists (select 1 from public.invoices where related_id in ('ae000000-0000-0000-0000-000000000005','ae000000-0000-0000-0000-000000000006')) then raise exception 'One-time or cross-tenant service billed'; end if;
end $$;

-- Legacy admin manually inserts a recurring invoice after its stale 28-day precheck.
set local role authenticated;
select set_config('request.jwt.claim.sub','ac000000-0000-0000-0000-000000000003',true);
insert into public.invoices(tenant_id,user_id,reference,description,amount_cents,related_type,related_id)
values
 (public.current_tenant_id(),'ac000000-0000-0000-0000-000000000001','staff-early','Service — Annual (recurring)',49900,'service_order','ae000000-0000-0000-0000-000000000001'),
 (public.current_tenant_id(),'ac000000-0000-0000-0000-000000000001','staff-duplicate','Service — Monthly (recurring)',4900,'service_order','ae000000-0000-0000-0000-000000000004');
do $$
begin
  if exists (select 1 from public.invoices where reference in ('staff-early','staff-duplicate')) then raise exception 'Manual renewal bypass'; end if;
  begin
    perform public.generate_due_invoices();
    raise exception 'Staff can launch all-tenant cron';
  exception when insufficient_privilege then null; end;
end $$;

-- Ordinary customer purchase is unaffected; customer cannot masquerade as producer.
select set_config('request.jwt.claim.sub','ac000000-0000-0000-0000-000000000001',true);
insert into public.invoices(tenant_id,user_id,reference,description,amount_cents,related_type,related_id)
values (public.current_tenant_id(),auth.uid(),'ordinary-purchase','Service — One time',9900,'service_order','ae000000-0000-0000-0000-000000000005');
do $$
begin
  if not exists (select 1 from public.invoices where reference='ordinary-purchase') then raise exception 'Ordinary purchase regressed'; end if;
  begin
    insert into public.invoices(tenant_id,user_id,reference,description,amount_cents,related_type,related_id)
    values (public.current_tenant_id(),auth.uid(),'customer-renew','Service — Monthly (recurring)',4900,'service_order','ae000000-0000-0000-0000-000000000004');
    raise exception 'Customer can generate renewal';
  exception when insufficient_privilege then null; end;
end $$;
rollback;

