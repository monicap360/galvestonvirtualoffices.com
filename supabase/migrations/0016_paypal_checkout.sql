-- GVO sandbox PayPal evidence; never updates Stripe, legacy check invoices,
-- office bookings or mailbox activation. Housing is a separate membership RPC.
create table public.gvo_paypal_invoice_approvals (
  invoice_id uuid primary key references public.invoices(id) on delete restrict,
  tenant_id uuid not null references public.tenants(id) on delete restrict,
  owner_id uuid not null references public.profiles(id) on delete restrict,
  amount_cents integer not null check (amount_cents > 0),
  approved_until timestamptz not null,
  revoked_at timestamptz
);
create table public.gvo_paypal_attempts (
  id uuid primary key,
  tenant_id uuid not null references public.tenants(id) on delete restrict,
  owner_id uuid references public.profiles(id) on delete restrict,
  invoice_id uuid references public.gvo_paypal_invoice_approvals(invoice_id) on delete restrict,
  kind text not null check (kind in ('technology','invoice')),
  amount_cents integer not null check (amount_cents > 0),
  currency text not null default 'USD' check (currency = 'USD'),
  merchant_id text not null check (merchant_id ~ '^[A-Za-z0-9_-]{1,64}$'),
  order_snapshot jsonb not null default '{}'::jsonb check (jsonb_typeof(order_snapshot) = 'object'),
  provider_order_id text unique,
  provider_capture_id text unique,
  captured_at timestamptz,
  created_at timestamptz not null default now(),
  check ((kind = 'technology' and owner_id is null and invoice_id is null) or
         (kind = 'invoice' and owner_id is not null and invoice_id is not null)),
  check ((provider_capture_id is null and captured_at is null) or
         (provider_order_id is not null and provider_capture_id is not null and captured_at is not null))
);
alter table public.gvo_paypal_attempts add constraint gvo_paypal_one_attempt_per_invoice unique(invoice_id);
alter table public.gvo_paypal_invoice_approvals enable row level security;
alter table public.gvo_paypal_attempts enable row level security;
revoke all on public.gvo_paypal_invoice_approvals, public.gvo_paypal_attempts from public, anon, authenticated;
grant select,insert,update on public.gvo_paypal_invoice_approvals, public.gvo_paypal_attempts to service_role;

create function public.record_gvo_paypal_sandbox_capture(
  p_attempt_id uuid, p_tenant_id uuid, p_provider_order_id text, p_provider_capture_id text,
  p_merchant_id text, p_paid_amount_cents integer, p_currency text
) returns boolean
language plpgsql
set search_path = pg_catalog, public
as $$
declare
  a public.gvo_paypal_attempts%rowtype;
begin
  select * into a from public.gvo_paypal_attempts where id=p_attempt_id and tenant_id=p_tenant_id for update;
  if not found or a.provider_order_id is distinct from p_provider_order_id or
     a.provider_order_id is null or a.amount_cents is distinct from p_paid_amount_cents or
     a.currency is distinct from p_currency or a.merchant_id is distinct from p_merchant_id or
     p_provider_capture_id is null or p_provider_capture_id !~ '^[A-Za-z0-9_-]{1,64}$' then
    return false;
  end if;
  if a.provider_capture_id is not null then
    return a.provider_capture_id = p_provider_capture_id;
  end if;
  update public.gvo_paypal_attempts set provider_capture_id=p_provider_capture_id,captured_at=clock_timestamp()
    where id=a.id and tenant_id=a.tenant_id;
  return true;
end;
$$;
revoke all on function public.record_gvo_paypal_sandbox_capture(uuid,uuid,text,text,text,integer,text)
  from public, anon, authenticated;
grant execute on function public.record_gvo_paypal_sandbox_capture(uuid,uuid,text,text,text,integer,text)
  to service_role;
