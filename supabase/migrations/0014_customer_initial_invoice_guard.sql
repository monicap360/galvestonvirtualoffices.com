-- Harden initial customer invoice creation without changing payment-provider
-- configuration, privileged staff reconciliation, or the guest signup flow.
begin;

create policy gvo_customer_service_invoice_guard on public.invoices
as restrictive for insert to authenticated
with check (
  related_type is distinct from 'service_order' or public.is_staff() or (
    user_id = (select auth.uid()) and tenant_id = public.current_tenant_id()
    and currency = 'usd'
    and exists (
      select 1 from public.service_orders o
      join public.services s on s.id = o.service_id and s.tenant_id = o.tenant_id
      where o.id = invoices.related_id and o.user_id = invoices.user_id
        and o.tenant_id = invoices.tenant_id
        and o.status in ('active','in_progress')
        and s.active and invoices.amount_cents = s.base_price_cents
    )
  )
);

create function public.guard_customer_initial_invoice()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  -- Staff and server-side payment providers retain their existing path.
  if current_user <> 'authenticated' or public.is_staff()
    or new.related_type is null
    or new.related_type not in ('service_order','subscription') then
    return new;
  end if;

  -- Use the respective renewal lock so the cron cannot race the customer
  -- invoice for an order already marked active by the legacy signup flow.
  if new.related_type = 'service_order' then
    perform pg_advisory_xact_lock(hashtext('gvo.service-renewal-invoices'));
  else
    perform pg_advisory_xact_lock(hashtext('gvo.mailbox-renewal-invoices'));
  end if;

  -- RLS scopes this query to the customer. All non-void invoices count;
  -- a voided invoice may be replaced. Do not alter preexisting records.
  if exists (
    select 1 from public.invoices i
    where i.tenant_id = new.tenant_id and i.user_id = new.user_id
      and i.related_type = new.related_type and i.related_id = new.related_id
      and i.status <> 'void'
  ) then
    raise unique_violation using message = 'Initial invoice already exists';
  end if;

  -- A customer-supplied timestamp must not shift the renewal schedule.
  new.created_at := now();
  return new;
end;
$$;

create trigger gvo_signup_initial_invoice_guard
before insert on public.invoices
for each row execute function public.guard_customer_initial_invoice();

commit;
