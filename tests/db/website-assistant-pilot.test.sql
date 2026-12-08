\set ON_ERROR_STOP on
-- Run against a new isolated database only. No customer data, network, or deliveries.
create role authenticated;
create role anon;
create schema auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth,public to authenticated,anon;
\ir ../../supabase/migrations/0001_init.sql
grant select,insert,update,delete on all tables in schema public to authenticated;
alter table public.services drop constraint services_category_check;
\ir ../../supabase/migrations/0011_website_assistant_pilot.sql

begin;
insert into public.tenants(id,slug,name) values
 ('10000000-0000-0000-0000-000000000001','pilot','Test Location'),
 ('10000000-0000-0000-0000-000000000002','other','Other Location');
insert into auth.users (id,email,raw_user_meta_data) values
 ('20000000-0000-0000-0000-000000000001','alpha@example.invalid','{"tenant_id":"10000000-0000-0000-0000-000000000001"}'),
 ('20000000-0000-0000-0000-000000000002','beta@example.invalid','{"tenant_id":"10000000-0000-0000-0000-000000000001"}'),
 ('20000000-0000-0000-0000-000000000003','staff@example.invalid','{"tenant_id":"10000000-0000-0000-0000-000000000001"}'),
 ('20000000-0000-0000-0000-000000000004','other@example.invalid','{"tenant_id":"10000000-0000-0000-0000-000000000002"}');
update public.profiles set role='admin' where id='20000000-0000-0000-0000-000000000003';
insert into public.services(id,tenant_id,name,slug,category,base_price_cents) values
 ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','Test Assistant','ai-assistant-starter','ai_assistant',14900),
 ('30000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','Test Other','test-other','ai_product',14900);
insert into public.service_orders(id,tenant_id,user_id,service_id,status) values
 ('40000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','in_progress'),
 ('40000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000001','in_progress'),
 ('40000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000002','active'),
 ('40000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','active');
insert into public.invoices(tenant_id,user_id,reference,amount_cents,related_type,related_id,status,paid_at) values
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','test-alpha',14900,'service_order','40000000-0000-0000-0000-000000000001','awaiting_payment',null),
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','test-beta',14900,'service_order','40000000-0000-0000-0000-000000000002','awaiting_payment',null),
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','test-beta-correct',14900,'service_order','40000000-0000-0000-0000-000000000002','awaiting_payment',null),
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','test-wrong-plan',14900,'service_order','40000000-0000-0000-0000-000000000003','awaiting_payment',null),
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','test-unproven-paid',14900,'service_order','40000000-0000-0000-0000-000000000004','paid',now());
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',true);
do $$
declare changed int;
begin
  begin
    update public.profiles set role='owner' where id=auth.uid();
    raise exception 'customer changed role';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.invoices(tenant_id,user_id,reference,amount_cents,related_type,related_id,status,paid_at)
      values (public.current_tenant_id(),auth.uid(),'test-fake',14900,'service_order',
        '40000000-0000-0000-0000-000000000001','paid',now());
    raise exception 'customer directly inserted a paid invoice';
  exception when insufficient_privilege then null; end;
  update public.invoices set status='paid',paid_at=now() where reference='test-alpha';
  get diagnostics changed = row_count;
  if changed <> 0 then raise exception 'customer marked own invoice paid'; end if;
  if public.gvo_website_assistant('40000000-0000-0000-0000-000000000001','status')->>'status' is distinct from 'unavailable'
     or public.gvo_website_assistant('40000000-0000-0000-0000-000000000004','status')->>'status' is distinct from 'unavailable' then
    raise exception 'unpaid or unproven legacy paid order unlocked';
  end if;
end $$;
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000003',true);
update public.invoices set status='paid',paid_at=now() where reference in ('test-alpha','test-wrong-plan');
update public.invoices set status='paid',paid_at=now(),amount_cents=1 where reference='test-beta';
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',true);
do $$
begin
  if public.gvo_website_assistant('40000000-0000-0000-0000-000000000002','status')->>'status' is distinct from 'unavailable' then
    raise exception 'wrong amount unlocked';
  end if;
  if public.gvo_website_assistant('40000000-0000-0000-0000-000000000001','activate')->>'status' is distinct from 'unavailable' then
    raise exception 'same-location other business could activate order';
  end if;
end $$;
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',true);
do $$
declare first_result jsonb; next_result jsonb;
begin
  if public.gvo_website_assistant('40000000-0000-0000-0000-000000000003','activate')->>'status' is distinct from 'unavailable' then
    raise exception 'another paid agent plan unlocked website assistant';
  end if;
  if public.gvo_website_assistant('40000000-0000-0000-0000-000000000001','activate')->>'status' is distinct from 'ready' then
    raise exception 'verified owner could not activate';
  end if;
  perform public.gvo_website_assistant('40000000-0000-0000-0000-000000000001','activate');
  if (select count(*) from public.gvo_assistant_workspaces) <> 1 then raise exception 'duplicate workspace'; end if;
  perform public.gvo_website_assistant('40000000-0000-0000-0000-000000000001','approve_faq','How late are you open?','Until five.');
  first_result := public.gvo_website_assistant('40000000-0000-0000-0000-000000000001','ask','  HOW LATE are you open?  ',null,'50000000-0000-0000-0000-000000000001');
  if first_result->>'outcome' is distinct from 'answered' or first_result->>'answer' is distinct from 'Until five.' or first_result->>'receipt' is null then
    raise exception 'stored answer did not survive the paid workspace path';
  end if;
  first_result := public.gvo_website_assistant('40000000-0000-0000-0000-000000000001','ask','Can I get a quote?',null,'50000000-0000-0000-0000-000000000002');
  if first_result->>'outcome' is distinct from 'needs_callback' or first_result->>'answer' is not null then raise exception 'unknown FAQ was fabricated'; end if;
  begin
    perform public.gvo_website_assistant('40000000-0000-0000-0000-000000000001','callback','Can I get a quote?',null,'50000000-0000-0000-0000-000000000003','guest@example.invalid',false);
    raise exception 'unconsented callback accepted';
  exception when invalid_parameter_value then null; end;
  first_result := public.gvo_website_assistant('40000000-0000-0000-0000-000000000001','callback','Can I get a quote?',null,'50000000-0000-0000-0000-000000000003','guest@example.invalid',true);
  next_result := public.gvo_website_assistant('40000000-0000-0000-0000-000000000001','callback','Can I get a quote?',null,'50000000-0000-0000-0000-000000000003','guest@example.invalid',true);
  if first_result->>'outcome' is distinct from 'callback_queued' or first_result->>'receipt' is null or next_result <> first_result then raise exception 'callback receipt/replay failed'; end if;
  if (select count(*) from public.gvo_assistant_runs where outcome='callback_queued') <> 1 then raise exception 'callback duplicate or missing'; end if;
  begin
    update public.gvo_assistant_runs set outcome='answered' where outcome='callback_queued';
    raise exception 'customer updated receipt directly';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',true);
do $$
begin
  if exists (select 1 from public.gvo_assistant_workspaces)
    or exists (select 1 from public.gvo_assistant_faqs)
    or exists (select 1 from public.gvo_assistant_runs) then raise exception 'same-location RLS leaked customer data'; end if;
end $$;
-- Verify both independently paid businesses at the same location can operate,
-- while their actual FAQ rows, callback contacts and immutable receipts stay separate.
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000003',true);
update public.invoices set status='paid',paid_at=now() where reference='test-beta-correct';
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',true);
do $$
declare receipt jsonb;
begin
  if public.gvo_website_assistant('40000000-0000-0000-0000-000000000002','activate')->>'status' is distinct from 'ready' then
    raise exception 'second same-location verified customer could not activate';
  end if;
  perform public.gvo_website_assistant('40000000-0000-0000-0000-000000000002','approve_faq','How late are you open?','Until seven.');
  receipt := public.gvo_website_assistant('40000000-0000-0000-0000-000000000002','ask','How late are you open?',null,'50000000-0000-0000-0000-000000000001');
  if receipt->>'answer' is distinct from 'Until seven.' then raise exception 'another business answer was used'; end if;
  perform public.gvo_website_assistant('40000000-0000-0000-0000-000000000002','callback','Beta callback',null,'50000000-0000-0000-0000-000000000003','guest-beta@example.invalid',true);
  if (select count(*) from public.gvo_assistant_runs where outcome='callback_queued') <> 1
    or exists (select 1 from public.gvo_assistant_faqs where answer='Until five.')
    or exists (select 1 from public.gvo_assistant_runs where contact_email='guest@example.invalid') then
      raise exception 'first paying business data leaked to second';
  end if;
  if public.gvo_website_assistant('40000000-0000-0000-0000-000000000001','approve_faq','How late are you open?','Wrong answer.')->>'status' is distinct from 'unavailable'
     or public.gvo_website_assistant('40000000-0000-0000-0000-000000000001','callback','Cross-customer write',null,'50000000-0000-0000-0000-000000000003','other@example.invalid',true)->>'status' is distinct from 'unavailable' then
    raise exception 'paying same-location business could write into another workspace';
  end if;
  begin
    update public.gvo_assistant_faqs set answer='changed from browser' where order_id='40000000-0000-0000-0000-000000000001';
    raise exception 'direct FAQ write was possible';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',true);
do $$
begin
  if (select count(*) from public.gvo_assistant_workspaces) <> 1
     or (select count(*) from public.gvo_assistant_runs where outcome='callback_queued') <> 1
     or (select answer from public.gvo_assistant_faqs) is distinct from 'Until five.'
     or exists (select 1 from public.gvo_assistant_runs where contact_email='guest-beta@example.invalid') then
    raise exception 'second business leaked or mutated first business';
  end if;
end $$;
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000004',true);
do $$
begin
  if exists (select 1 from public.gvo_assistant_runs)
    or public.gvo_website_assistant('40000000-0000-0000-0000-000000000001','status')->>'status' is distinct from 'unavailable'
    or public.gvo_website_assistant('40000000-0000-0000-0000-000000000001','approve_faq','Outside edit','Not valid')->>'status' is distinct from 'unavailable'
    or public.gvo_website_assistant('40000000-0000-0000-0000-000000000002','callback','Outside write',null,'50000000-0000-0000-0000-000000000003','foreign@example.invalid',true)->>'status' is distinct from 'unavailable' then
      raise exception 'other location accessed workspace';
  end if;
end $$;
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000003',true);
update public.invoices set status='void' where reference='test-alpha';
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',true);
do $$
begin
  if public.gvo_website_assistant('40000000-0000-0000-0000-000000000001','ask','How late are you open?',null,'50000000-0000-0000-0000-000000000004')->>'status' is distinct from 'unavailable' then
    raise exception 'revoked payment did not stop runs';
  end if;
  if has_function_privilege('anon','public.gvo_website_assistant(uuid,text,text,text,uuid,text,boolean)','execute') then
    raise exception 'anon has execution access';
  end if;
end $$;
rollback;
