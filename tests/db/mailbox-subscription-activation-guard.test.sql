\set ON_ERROR_STOP on
-- Fresh isolated local/CI database only. Never run against customer data.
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
insert into public.mailbox_plans(id,tenant_id,name,slug,price_cents,active) values
 ('ad000000-0000-0000-0000-000000000001','ab000000-0000-0000-0000-000000000001','Monthly','monthly',4900,true),
 ('ad000000-0000-0000-0000-000000000002','ab000000-0000-0000-0000-000000000002','Other location','other',4900,true),
 ('ad000000-0000-0000-0000-000000000003','ab000000-0000-0000-0000-000000000001','Inactive','inactive',4900,false);

set local role authenticated;
select set_config('request.jwt.claim.sub','ac000000-0000-0000-0000-000000000001',true);
do $$
begin
  begin
    insert into public.mailbox_subscriptions(tenant_id,user_id,plan_id,mailbox_number,status)
      values (public.current_tenant_id(),auth.uid(),'ad000000-0000-0000-0000-000000000001','test-direct','active');
    raise exception 'Customer directly created active subscription';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.mailbox_subscriptions(tenant_id,user_id,plan_id,mailbox_number)
      values (public.current_tenant_id(),auth.uid(),'ad000000-0000-0000-0000-000000000002','test-other-plan');
    raise exception 'Customer used another tenant plan';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.mailbox_subscriptions(tenant_id,user_id,plan_id,mailbox_number)
      values (public.current_tenant_id(),auth.uid(),'ad000000-0000-0000-0000-000000000003','test-inactive-plan');
    raise exception 'Customer used inactive plan';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.mailbox_subscriptions(tenant_id,user_id,plan_id,mailbox_number,started_at)
      values (public.current_tenant_id(),auth.uid(),'ad000000-0000-0000-0000-000000000001','test-started',now());
    raise exception 'Customer set activation timestamp';
  exception when insufficient_privilege then null; end;
end $$;

insert into public.mailbox_subscriptions(id,tenant_id,user_id,plan_id,mailbox_number)
 values ('ae000000-0000-0000-0000-000000000001',public.current_tenant_id(),auth.uid(),'ad000000-0000-0000-0000-000000000001','test-pending');
insert into public.mailbox_subscriptions(id,tenant_id,user_id,plan_id,mailbox_number)
 values ('ae000000-0000-0000-0000-000000000002',public.current_tenant_id(),auth.uid(),'ad000000-0000-0000-0000-000000000001','test-underpay-pending');
insert into public.invoices(tenant_id,user_id,reference,amount_cents,related_type,related_id)
 values (public.current_tenant_id(),auth.uid(),'test-correct',4900,'subscription','ae000000-0000-0000-0000-000000000001');

do $$ declare changed int;
begin
  if not exists (select 1 from public.mailbox_subscriptions where mailbox_number='test-pending' and status='pending')
     or not exists (select 1 from public.invoices where reference='test-correct' and status='awaiting_payment') then
    raise exception 'Legitimate onboarding failed';
  end if;
  begin
    insert into public.invoices(tenant_id,user_id,reference,amount_cents,related_type,related_id)
     values (public.current_tenant_id(),auth.uid(),'test-underpay',1,'subscription','ae000000-0000-0000-0000-000000000002');
    raise exception 'Customer created underpriced mailbox invoice';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.invoices(tenant_id,user_id,reference,amount_cents,related_type,related_id)
     values (public.current_tenant_id(),auth.uid(),'test-missing',4900,'subscription','ae000000-0000-0000-0000-000000000009');
    raise exception 'Customer created invoice for missing subscription';
  exception when insufficient_privilege then null; end;
  update public.mailbox_subscriptions set status='active' where mailbox_number='test-pending';
  get diagnostics changed = row_count;
  if changed <> 0 then raise exception 'Customer updated subscription'; end if;
  delete from public.mailbox_subscriptions where mailbox_number='test-pending';
  get diagnostics changed = row_count;
  if changed <> 0 then raise exception 'Customer deleted subscription'; end if;
  update public.invoices set status='paid', paid_at=now() where reference='test-correct';
  get diagnostics changed = row_count;
  if changed <> 0 then raise exception 'Customer marked invoice paid'; end if;
end $$;

select set_config('request.jwt.claim.sub','ac000000-0000-0000-0000-000000000004',true);
do $$
begin
  if exists (select 1 from public.mailbox_subscriptions where mailbox_number='test-pending') then
    raise exception 'Neighbor customer can read subscription';
  end if;
  begin
    insert into public.invoices(tenant_id,user_id,reference,amount_cents,related_type,related_id)
      values (public.current_tenant_id(),auth.uid(),'test-neighbor',4900,'subscription','ae000000-0000-0000-0000-000000000001');
    raise exception 'Customer attached invoice to neighbor subscription';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claim.sub','ac000000-0000-0000-0000-000000000002',true);
do $$
begin
  if exists (select 1 from public.mailbox_subscriptions where mailbox_number='test-pending')
    or exists (select 1 from public.invoices where reference='test-correct') then
    raise exception 'Other tenant can read billing records';
  end if;
end $$;

select set_config('request.jwt.claim.sub','ac000000-0000-0000-0000-000000000003',true);
update public.invoices set status='paid',paid_at=now() where reference='test-correct';
update public.mailbox_subscriptions set status='active',started_at=now() where mailbox_number='test-pending';
insert into public.invoices(tenant_id,user_id,reference,amount_cents,related_type,related_id)
 values (public.current_tenant_id(),'ac000000-0000-0000-0000-000000000001','test-renewal',4900,'subscription','ae000000-0000-0000-0000-000000000001');
do $$
begin
  if not exists (select 1 from public.mailbox_subscriptions where mailbox_number='test-pending' and status='active')
    or not exists (select 1 from public.invoices where reference='test-correct' and status='paid')
    or not exists (select 1 from public.invoices where reference='test-renewal' and status='awaiting_payment') then
    raise exception 'Staff payment/activation/renewal path regressed';
  end if;
end $$;
rollback;
