-- Separate guest technology-services orders; never modify mailbox or office invoices.
create table public.technology_orders (
  id uuid primary key,
  tenant_id uuid not null references public.tenants(id),
  offer_slug text not null,
  offer_title text not null,
  amount_cents integer not null check (amount_cents > 0),
  customer_name text not null,
  customer_email text not null,
  customer_phone text,
  delivery text not null check (delivery in ('remote','in_person')),
  notes text not null default '',
  payment_status text not null default 'pending' check (payment_status in ('pending','paid','expired')),
  stripe_mode text not null check (stripe_mode in ('test','live')),
  stripe_session_id text unique,
  stripe_payment_intent text unique,
  fulfillment_status text not null default 'awaiting_payment' check (fulfillment_status in ('awaiting_payment','needs_scheduling','scheduled','completed')),
  created_at timestamptz not null default now(),
  receipt_accepted boolean,
  staff_notice_accepted boolean,
  paid_at timestamptz
);
create index technology_orders_tenant_idx on public.technology_orders(tenant_id, created_at desc);
alter table public.technology_orders enable row level security;
revoke all on public.technology_orders from anon, authenticated;
grant select on public.technology_orders to authenticated;
grant all on public.technology_orders to service_role;
create policy "technology staff read own tenant" on public.technology_orders for select to authenticated
  using (public.is_staff() and tenant_id = public.current_tenant_id());
