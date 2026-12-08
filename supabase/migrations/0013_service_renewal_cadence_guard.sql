-- Staging-first: correct service renewal cadence for the cron and legacy staff UI.
-- The legacy UI still inserts "Service — ... (recurring)" invoices directly.
-- Keep the same 28-day monthly convention as existing mailboxes; annual plans
-- must wait a calendar year. A later app change can consolidate staff RPCs.
begin;

create function public.guard_service_renewal_invoice()
returns trigger language plpgsql security invoker set search_path = '' set timezone = 'UTC' as $$
declare
  cadence text;
  amount integer;
begin
  -- Both existing producers have this explicit renewal marker. Ordinary
  -- purchase/quote invoices retain their existing behavior.
  if new.related_type is distinct from 'service_order'
    or new.description not like 'Service — % (recurring)' then
    return new;
  end if;

  if current_user in ('anon','authenticated') and not public.is_staff() then
    raise insufficient_privilege;
  end if;

  -- Taken before checking invoice history, including direct staff inserts.
  -- A shared transaction lock serializes both producer paths.
  perform pg_advisory_xact_lock(hashtext('gvo.service-renewal-invoices'));

  select s.interval, s.base_price_cents into cadence, amount
  from public.service_orders o
  join public.services s on s.id = o.service_id and s.tenant_id = o.tenant_id
  where o.id = new.related_id and o.tenant_id = new.tenant_id
    and o.user_id = new.user_id and o.status = 'active';
  if cadence is null or new.amount_cents is distinct from amount
    or new.status <> 'awaiting_payment' or new.payment_method <> 'check'
    or new.currency <> 'usd' or new.paid_at is not null then
    return null;
  end if;

  if exists (
    select 1 from public.invoices i
    where i.tenant_id = new.tenant_id and i.user_id = new.user_id
      and i.related_type = 'service_order' and i.related_id = new.related_id
      and (case when cadence = 'year' then i.created_at + interval '1 year'
                else i.created_at + interval '28 days' end) > now()
  ) then
    -- Legacy admin code only expects the insert to finish. A not-due request
    -- is an idempotent no-op, not an additional invoice.
    return null;
  end if;
  return new;
end;
$$;

create trigger gvo_service_renewal_invoice_guard
before insert on public.invoices
for each row execute function public.guard_service_renewal_invoice();

create or replace function public.generate_due_invoices()
returns void language plpgsql security definer set search_path = '' set timezone = 'UTC' as $$
begin
  perform public.generate_due_mailbox_invoices(null);
  perform pg_advisory_xact_lock(hashtext('gvo.service-renewal-invoices'));

  insert into public.invoices
    (tenant_id, user_id, reference, description, amount_cents, payment_method, status, related_type, related_id)
  select o.tenant_id, o.user_id, 'GVO-' || upper(substr(md5(random()::text), 1, 6)),
         'Service — ' || sv.name || ' (recurring)', sv.base_price_cents,
         'check', 'awaiting_payment', 'service_order', o.id
  from public.service_orders o
  join public.services sv on sv.id = o.service_id and sv.tenant_id = o.tenant_id
  where o.status = 'active' and sv.interval is not null
    and not exists (
      select 1 from public.invoices i
      where i.tenant_id = o.tenant_id and i.user_id = o.user_id
        and i.related_type = 'service_order' and i.related_id = o.id
        and (case when sv.interval = 'year' then i.created_at + interval '1 year'
                  else i.created_at + interval '28 days' end) > now()
    );
end;
$$;

revoke execute on function public.generate_due_invoices() from public, anon, authenticated;
commit;
