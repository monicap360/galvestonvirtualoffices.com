-- Staging-first: protect customer-created mailbox subscriptions and initial invoices.
-- Staff retain same-tenant operations via the existing permissive policies.
begin;

create policy gvo_mailbox_insert_guard on public.mailbox_subscriptions
  as restrictive for insert to authenticated
  with check (
    tenant_id = public.current_tenant_id()
    and (public.is_staff() or (
      user_id = (select auth.uid()) and status = 'pending' and started_at is null
      and exists (
        select 1 from public.mailbox_plans p
        where p.id = mailbox_subscriptions.plan_id
          and p.tenant_id = mailbox_subscriptions.tenant_id and p.active
      )
    ))
  );

create policy gvo_mailbox_update_guard on public.mailbox_subscriptions
  as restrictive for update to authenticated
  using (public.is_staff()) with check (public.is_staff());

create policy gvo_mailbox_delete_guard on public.mailbox_subscriptions
  as restrictive for delete to authenticated
  using (public.is_staff());

-- 0011 already blocks customer updates/deletes of invoices. Also bind new
-- customer mailbox invoices to the customer's pending subscription and price.
create policy gvo_mailbox_invoice_insert_guard on public.invoices
  as restrictive for insert to authenticated
  with check (
    related_type is distinct from 'subscription' or public.is_staff() or (
      user_id = (select auth.uid()) and tenant_id = public.current_tenant_id()
      and status = 'awaiting_payment' and paid_at is null
      and payment_method = 'check' and currency = 'usd'
      and exists (
        select 1 from public.mailbox_subscriptions s
        join public.mailbox_plans p on p.id = s.plan_id and p.tenant_id = s.tenant_id
        where s.id = invoices.related_id and s.user_id = invoices.user_id
          and s.tenant_id = invoices.tenant_id and s.status = 'pending'
          and p.active and invoices.amount_cents = p.price_cents
      )
    )
  );
commit;
