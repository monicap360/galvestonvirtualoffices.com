\set ON_ERROR_STOP on
-- Disposable local/CI database only.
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
\ir ../../supabase/migrations/0014_customer_initial_invoice_guard.sql

begin;
insert into public.tenants(id,slug,name) values
 ('ab000000-0000-0000-0000-000000000001','test-alpha','Alpha'),
 ('ab000000-0000-0000-0000-000000000002','test-beta','Beta');
insert into auth.users(id,email,raw_user_meta_data) values
 ('ac000000-0000-0000-0000-000000000001','alpha@invalid.example','{"tenant_id":"ab000000-0000-0000-0000-000000000001"}'),
 ('ac000000-0000-0000-0000-000000000002','beta@invalid.example','{"tenant_id":"ab000000-0000-0000-0000-000000000002"}'),
 ('ac000000-0000-0000-0000-000000000003','staff@invalid.example','{"tenant_id":"ab000000-0000-0000-0000-000000000001"}'),
 ('ac000000-0000-0000-0000-000000000004','neighbor@invalid.example','{"tenant_id":"ab000000-0000-0000-0000-000000000001"}');
update public.profiles set role='admin' where id='ac000000-0000-0000-0000-000000000003';
insert into public.services(id,tenant_id,name,slug,category,base_price_cents,interval) values
 ('ad000000-0000-0000-0000-000000000001','ab000000-0000-0000-0000-000000000001','Annual','annual','marketing_assistant',49900,'year'),
 ('ad000000-0000-0000-0000-000000000002','ab000000-0000-0000-0000-000000000002','Foreign','foreign','marketing_assistant',49900,'year');
insert into public.service_orders(id,tenant_id,user_id,service_id,status) values
 ('ae000000-0000-0000-0000-000000000001','ab000000-0000-0000-0000-000000000001','ac000000-0000-0000-0000-000000000001','ad000000-0000-0000-0000-000000000001','active'),
 ('ae000000-0000-0000-0000-000000000002','ab000000-0000-0000-0000-000000000001','ac000000-0000-0000-0000-000000000004','ad000000-0000-0000-0000-000000000001','active'),
 ('ae000000-0000-0000-0000-000000000003','ab000000-0000-0000-0000-000000000001','ac000000-0000-0000-0000-000000000001','ad000000-0000-0000-0000-000000000002','active');
insert into public.mailbox_plans(id,tenant_id,name,slug,price_cents) values
 ('af000000-0000-0000-0000-000000000001','ab000000-0000-0000-0000-000000000001','Monthly','monthly',4900);
set local role authenticated;
select set_config('request.jwt.claim.sub','ac000000-0000-0000-0000-000000000001',true);
do $$
begin
  begin
    insert into public.invoices(tenant_id,user_id,reference,amount_cents,related_type,related_id)
    values (public.current_tenant_id(),auth.uid(),'underpay',1,'service_order','ae000000-0000-0000-0000-000000000001');
    raise exception 'Customer service underpayment accepted';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.invoices(tenant_id,user_id,reference,amount_cents,related_type,related_id)
    values (public.current_tenant_id(),auth.uid(),'neighbor',49900,'service_order','ae000000-0000-0000-0000-000000000002');
    raise exception 'Customer invoice for neighbor accepted';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.invoices(tenant_id,user_id,reference,amount_cents,related_type,related_id)
    values (public.current_tenant_id(),auth.uid(),'foreign',49900,'service_order','ae000000-0000-0000-0000-000000000003');
    raise exception 'Customer invoice for cross-tenant service accepted';
  exception when insufficient_privilege then null; end;
end $$;
insert into public.invoices(tenant_id,user_id,reference,amount_cents,related_type,related_id,created_at)
 values (public.current_tenant_id(),auth.uid(),'legit',49900,'service_order','ae000000-0000-0000-0000-000000000001',now()-interval '2 years');
insert into public.mailbox_subscriptions(id,tenant_id,user_id,plan_id,mailbox_number)
 values ('a1000000-0000-0000-0000-000000000001',public.current_tenant_id(),auth.uid(),'af000000-0000-0000-0000-000000000001','test-pending');
insert into public.invoices(tenant_id,user_id,reference,amount_cents,related_type,related_id)
 values (public.current_tenant_id(),auth.uid(),'mailbox',4900,'subscription','a1000000-0000-0000-0000-000000000001');
do $$
begin
  if not exists (select 1 from public.invoices where reference='legit' and created_at=now()) then raise exception 'Signup invoice timestamp not normalized'; end if;
  begin
    insert into public.invoices(tenant_id,user_id,reference,amount_cents,related_type,related_id)
      values (public.current_tenant_id(),auth.uid(),'dupe-service',49900,'service_order','ae000000-0000-0000-0000-000000000001');
    raise exception 'Duplicate service initial invoice accepted';
  exception when unique_violation then null; end;
  begin
    insert into public.invoices(tenant_id,user_id,reference,amount_cents,related_type,related_id)
      values (public.current_tenant_id(),auth.uid(),'dupe-mailbox',4900,'subscription','a1000000-0000-0000-0000-000000000001');
    raise exception 'Duplicate mailbox initial invoice accepted';
  exception when unique_violation then null; end;
end $$;
select set_config('request.jwt.claim.sub','ac000000-0000-0000-0000-000000000003',true);
update public.invoices set status='void' where reference='legit';
-- Authorized staff retains the existing non-check invoice path and quoting.
insert into public.invoices(tenant_id,user_id,reference,amount_cents,related_type,related_id,payment_method)
 values (public.current_tenant_id(),'ac000000-0000-0000-0000-000000000004','staff-card',45000,'service_order','ae000000-0000-0000-0000-000000000002','card');
select set_config('request.jwt.claim.sub','ac000000-0000-0000-0000-000000000001',true);
insert into public.invoices(tenant_id,user_id,reference,amount_cents,related_type,related_id)
 values (public.current_tenant_id(),auth.uid(),'reissued',49900,'service_order','ae000000-0000-0000-0000-000000000001');
do $$
begin
 if not exists (select 1 from public.invoices where reference='reissued' and status='awaiting_payment') then raise exception 'Void replacement blocked'; end if;
end $$;
rollback;
