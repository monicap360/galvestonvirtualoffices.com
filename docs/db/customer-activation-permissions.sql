-- Staging-first candidate. Do not apply to production before the regression suite.
begin;
set local lock_timeout = '3s';

-- Profile editors can edit contact details, not app identity or permissions.
revoke update on public.profiles from public, anon, authenticated;
revoke update (id, tenant_id, email, role, created_at)
  on public.profiles from public, anon, authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

-- These restrictive rules complement existing tenant-scoped policies; they
-- do not grant access on their own. Existing checkout still inserts invoices.
drop policy if exists invoices_customer_insert_guard on public.invoices;
create policy invoices_customer_insert_guard on public.invoices
  as restrictive for insert to authenticated
  with check (
    tenant_id = public.current_tenant_id()
    and (public.is_staff() or (
      user_id = (select auth.uid())
      and status = 'awaiting_payment'
      and paid_at is null
      and payment_method = 'check'
      and amount_cents >= 0
    ))
  );
drop policy if exists invoices_staff_update_guard on public.invoices;
create policy invoices_staff_update_guard on public.invoices
  as restrictive for update to authenticated
  using (tenant_id = public.current_tenant_id() and public.is_staff())
  with check (tenant_id = public.current_tenant_id() and public.is_staff());
drop policy if exists invoices_staff_delete_guard on public.invoices;
create policy invoices_staff_delete_guard on public.invoices
  as restrictive for delete to authenticated
  using (tenant_id = public.current_tenant_id() and public.is_staff());

drop policy if exists orders_customer_insert_guard on public.service_orders;
create policy orders_customer_insert_guard on public.service_orders
  as restrictive for insert to authenticated
  with check (
    tenant_id = public.current_tenant_id()
    and (public.is_staff() or (
      user_id = (select auth.uid())
      and status in ('inquiry', 'in_progress', 'active')
      and quoted_price_cents is null
      and exists (
        select 1 from public.services s
        where s.id = service_orders.service_id
          and s.tenant_id = service_orders.tenant_id
          and s.active
      )
    ))
  );
drop policy if exists orders_staff_update_guard on public.service_orders;
create policy orders_staff_update_guard on public.service_orders
  as restrictive for update to authenticated
  using (tenant_id = public.current_tenant_id() and public.is_staff())
  with check (tenant_id = public.current_tenant_id() and public.is_staff());
drop policy if exists orders_staff_delete_guard on public.service_orders;
create policy orders_staff_delete_guard on public.service_orders
  as restrictive for delete to authenticated
  using (tenant_id = public.current_tenant_id() and public.is_staff());

-- A separate, explicit provisioning record is still required before runtime
-- access. Existing service order statuses and invoice rows are not trusted
-- proof of successful prior provisioning or payment.
do $$
begin
  if has_column_privilege('authenticated', 'public.profiles', 'tenant_id', 'update')
     or has_column_privilege('authenticated', 'public.profiles', 'role', 'update')
     or not has_column_privilege('authenticated', 'public.profiles', 'full_name', 'update') then
    raise exception 'Unexpected effective profile grants; rolled back';
  end if;
  if exists (
    select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname in ('profiles','service_orders','invoices')
      and not c.relrowsecurity
  ) then
    raise exception 'Expected RLS on customer-facing tables; rolled back';
  end if;
end;
$$;
commit;
