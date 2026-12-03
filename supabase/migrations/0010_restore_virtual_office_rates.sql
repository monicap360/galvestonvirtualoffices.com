-- Keep the original Starter row for existing subscriptions. New customers
-- choose one of the restored offers. Apply after the Galveston catalog is seeded.
begin;

insert into public.mailbox_plans
  (tenant_id, name, slug, description, price_cents, interval, features)
select p.tenant_id, offer.name, offer.slug, offer.description, offer.price_cents,
       offer.interval, p.features
from public.mailbox_plans p
join public.tenants t on t.id = p.tenant_id
cross join (values
  ('Virtual Mailbox — Monthly', 'virtual-mailbox-monthly',
   'Receive letters and packages at a Galveston street address. Get notified when mail arrives and pick it up locally.', 2999, 'month'),
  ('Virtual Mailbox — Annual', 'virtual-mailbox-annual',
   'Keep a Galveston mailing address year-round with local pickup and one annual bill.', 19900, 'year'),
  ('One-Person Virtual Office', 'one-person-virtual-office',
   'Give your solo business a Galveston street address for business mail. Ask us about adding mail forwarding.', 3500, 'month')
) as offer(name, slug, description, price_cents, interval)
where t.slug = 'galveston' and p.slug = 'starter'
on conflict (tenant_id, slug) do nothing;

update public.mailbox_plans p
set active = false
from public.tenants t
where p.tenant_id = t.id and t.slug = 'galveston' and p.slug = 'starter';

drop policy if exists plans_subscriber_read on public.mailbox_plans;
create policy plans_subscriber_read on public.mailbox_plans
for select to authenticated
using (
  tenant_id = public.current_tenant_id()
  and exists (
    select 1 from public.mailbox_subscriptions s
    where s.plan_id = mailbox_plans.id
      and s.tenant_id = mailbox_plans.tenant_id and s.user_id = auth.uid()
  )
);

-- Use the same cadence for scheduled and staff-requested mailbox invoices.
create or replace function public.generate_due_mailbox_invoices(target_tenant uuid)
returns void language plpgsql security invoker set search_path = '' set timezone = 'UTC' as $$
begin
  if current_user in ('anon', 'authenticated') and (
    target_tenant is distinct from public.current_tenant_id()
    or not public.is_staff()
  ) then
    raise insufficient_privilege;
  end if;

  -- Serialize both entry points so a staff run and the daily job cannot bill twice.
  perform pg_advisory_xact_lock(hashtext('gvo.mailbox-renewal-invoices'));

  insert into public.invoices
    (tenant_id, user_id, reference, description, amount_cents, payment_method, status, related_type, related_id)
  select s.tenant_id, s.user_id, 'GVO-' || upper(substr(md5(random()::text), 1, 6)),
         p.name || case when p.interval = 'year' then ' (annual)' else ' (monthly)' end,
         p.price_cents, 'check', 'awaiting_payment', 'subscription', s.id
  from public.mailbox_subscriptions s
  join public.mailbox_plans p on p.id = s.plan_id and p.tenant_id = s.tenant_id
  where s.status = 'active'
    and (target_tenant is null or s.tenant_id = target_tenant)
    and not exists (
      select 1 from public.invoices i
      where i.tenant_id = s.tenant_id
        and i.related_type = 'subscription' and i.related_id = s.id
        and (
          case when p.interval = 'year' then i.created_at + interval '1 year'
               else i.created_at + interval '28 days' end
        ) > now()
    );
end;
$$;

revoke execute on function public.generate_due_mailbox_invoices(uuid) from public, anon;
grant execute on function public.generate_due_mailbox_invoices(uuid) to authenticated;

create or replace function public.generate_due_invoices()
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.generate_due_mailbox_invoices(null);

  -- Preserve the existing recurring service billing path.
  insert into public.invoices
    (tenant_id, user_id, reference, description, amount_cents, payment_method, status, related_type, related_id)
  select o.tenant_id, o.user_id, 'GVO-' || upper(substr(md5(random()::text), 1, 6)),
         'Service — ' || sv.name || ' (recurring)', sv.base_price_cents,
         'check', 'awaiting_payment', 'service_order', o.id
  from public.service_orders o
  join public.services sv on sv.id = o.service_id
  where o.status = 'active' and sv.interval is not null
    and not exists (
      select 1 from public.invoices i
      where i.related_type = 'service_order' and i.related_id = o.id
        and i.created_at > now() - interval '28 days'
    );
end;
$$;

-- The scheduled job invokes this all-tenant function as the database owner.
revoke execute on function public.generate_due_invoices() from public, anon, authenticated;

commit;
