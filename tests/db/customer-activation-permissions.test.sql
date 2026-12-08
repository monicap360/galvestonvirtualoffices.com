\set ON_ERROR_STOP on
-- Local/CI database only. A fresh isolated database is required.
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
\ir ../../docs/db/customer-activation-permissions.sql

begin;
insert into public.tenants(id,slug,name) values
 ('ab000000-0000-0000-0000-000000000001','test-alpha','Test Alpha'),
 ('ab000000-0000-0000-0000-000000000002','test-beta','Test Beta');
insert into auth.users (id,email,raw_user_meta_data) values
 ('ac000000-0000-0000-0000-000000000001','alpha@invalid.example','{"tenant_id":"ab000000-0000-0000-0000-000000000001"}'),
 ('ac000000-0000-0000-0000-000000000002','beta@invalid.example','{"tenant_id":"ab000000-0000-0000-0000-000000000002"}'),
 ('ac000000-0000-0000-0000-000000000003','staff@invalid.example','{"tenant_id":"ab000000-0000-0000-0000-000000000001"}');
update public.profiles set role='admin' where id='ac000000-0000-0000-0000-000000000003';
insert into public.services(id,tenant_id,name,slug,category,base_price_cents) values
 ('ad000000-0000-0000-0000-000000000001','ab000000-0000-0000-0000-000000000001','Test Plan','test-plan','marketing_assistant',19900);

set local role authenticated;
select set_config('request.jwt.claim.sub','ac000000-0000-0000-0000-000000000001',true);
update public.profiles set full_name='Alpha customer' where id=auth.uid();
insert into public.service_orders(id,tenant_id,user_id,service_id,status)
 values ('ae000000-0000-0000-0000-000000000001',public.current_tenant_id(),auth.uid(),'ad000000-0000-0000-0000-000000000001','in_progress');
insert into public.invoices(id,tenant_id,user_id,reference,amount_cents,related_type,related_id)
 values ('af000000-0000-0000-0000-000000000001',public.current_tenant_id(),auth.uid(),'test-invoice',19900,'service_order','ae000000-0000-0000-0000-000000000001');

do $$ declare changed int;
begin
  if not exists (select 1 from public.profiles where id=auth.uid() and full_name='Alpha customer') then
    raise exception 'Customer lost contact edit access';
  end if;
  if not exists (select 1 from public.invoices where reference='test-invoice' and status='awaiting_payment') then
    raise exception 'Legitimate pending invoice creation failed';
  end if;
  update public.invoices set description='customer edit' where reference='test-invoice';
  get diagnostics changed = row_count;
  if changed <> 0 then raise exception 'Invoice edit must require staff'; end if;
  update public.service_orders set notes='customer edit' where id='ae000000-0000-0000-0000-000000000001';
  get diagnostics changed = row_count;
  if changed <> 0 then raise exception 'Order edit must require staff'; end if;
end $$;

select set_config('request.jwt.claim.sub','ac000000-0000-0000-0000-000000000002',true);
do $$
begin
  if exists (select 1 from public.invoices where reference='test-invoice')
     or exists (select 1 from public.service_orders where id='ae000000-0000-0000-0000-000000000001') then
    raise exception 'A different tenant can see private billing records';
  end if;
end $$;

select set_config('request.jwt.claim.sub','ac000000-0000-0000-0000-000000000003',true);
update public.invoices set status='paid',paid_at=now() where reference='test-invoice';
do $$
begin
  if not exists (select 1 from public.invoices where reference='test-invoice' and status='paid') then
    raise exception 'Authorized staff payment processing regressed';
  end if;
end $$;
rollback;
