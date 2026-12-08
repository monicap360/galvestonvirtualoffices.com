-- Website Assistant managed pilot. Stage, test and approve separately before production.
-- Location tenancy is not a customer workspace. One workspace belongs to one order owner.
begin;

-- Existing broad owner policies remain for reads; customers cannot manufacture
-- a paid invoice or elevate the identity used by the new payment proof.
revoke update on public.profiles from public, anon, authenticated;
revoke update (id, tenant_id, email, role, created_at) on public.profiles from public, anon, authenticated;
grant update (full_name, phone) on public.profiles to authenticated;
create policy gvo_pilot_invoice_insert_guard on public.invoices as restrictive for insert to authenticated
  with check (public.is_staff() or (
    user_id = (select auth.uid()) and tenant_id = public.current_tenant_id()
    and status = 'awaiting_payment' and paid_at is null and amount_cents >= 0
    and payment_method = 'check'
  ));
create policy gvo_pilot_invoice_update_guard on public.invoices as restrictive for update to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy gvo_pilot_invoice_delete_guard on public.invoices as restrictive for delete to authenticated
  using (public.is_staff());
create policy gvo_pilot_order_update_guard on public.service_orders as restrictive for update to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy gvo_pilot_order_delete_guard on public.service_orders as restrictive for delete to authenticated
  using (public.is_staff());

create schema gvo_pilot_private;
revoke all on schema gvo_pilot_private from public;
grant usage on schema gvo_pilot_private to authenticated;

create table gvo_pilot_private.verified_check_receipts (
  invoice_id uuid primary key references public.invoices(id) on delete restrict,
  order_id uuid not null references public.service_orders(id) on delete restrict,
  tenant_id uuid not null references public.tenants(id) on delete restrict,
  owner_id uuid not null references public.profiles(id) on delete restrict,
  verified_by uuid not null references public.profiles(id) on delete restrict,
  amount_cents integer not null check (amount_cents > 0),
  verified_at timestamptz not null default now()
);
create index gvo_pilot_payment_order_idx on gvo_pilot_private.verified_check_receipts(order_id, verified_at desc);
alter table gvo_pilot_private.verified_check_receipts enable row level security;
revoke all on gvo_pilot_private.verified_check_receipts from public, anon, authenticated;

create function gvo_pilot_private.record_verified_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- No backfill: only a real awaiting-payment to paid transition by signed-in
  -- staff in the same location creates evidence. Checked again on every run.
  if (old.status = 'awaiting_payment' and new.status = 'paid' and new.paid_at is not null
      and new.related_type = 'service_order' and new.payment_method = 'check'
      and new.currency = 'usd' and old.tenant_id = new.tenant_id and old.user_id = new.user_id
      and old.related_type = new.related_type and old.related_id = new.related_id
      and old.amount_cents = new.amount_cents) then
    insert into gvo_pilot_private.verified_check_receipts(invoice_id,order_id,tenant_id,owner_id,verified_by,amount_cents)
    select new.id, o.id, o.tenant_id, o.user_id, p.id, new.amount_cents
    from public.profiles p
    join public.service_orders o on o.id = new.related_id
    join public.services s on s.id = o.service_id and s.tenant_id = o.tenant_id
    where p.id = (select auth.uid()) and p.role in ('admin','owner') and p.tenant_id = new.tenant_id
      and o.tenant_id = new.tenant_id and o.user_id = new.user_id and o.status in ('in_progress','active')
      and s.active and s.category = 'ai_assistant' and s.slug in ('ai-assistant-starter','ai-assistant-pro')
      and s.base_price_cents > 0 and new.amount_cents = s.base_price_cents
    on conflict (invoice_id) do nothing;
  end if;
  return new;
end $$;
revoke all on function gvo_pilot_private.record_verified_check() from public, anon, authenticated;
create trigger gvo_pilot_verified_check after update of status on public.invoices
for each row execute function gvo_pilot_private.record_verified_check();

create table public.gvo_assistant_workspaces (
  order_id uuid primary key references public.service_orders(id) on delete restrict,
  tenant_id uuid not null references public.tenants(id) on delete restrict,
  owner_id uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index gvo_assistant_workspace_owner_idx on public.gvo_assistant_workspaces(owner_id, tenant_id);
create table public.gvo_assistant_faqs (
  order_id uuid not null references public.gvo_assistant_workspaces(order_id) on delete restrict,
  normalized_question text not null,
  question text not null,
  answer text not null,
  approved_at timestamptz not null default now(),
  primary key (order_id, normalized_question),
  check (char_length(question) between 1 and 240),
  check (char_length(answer) between 1 and 1200)
);
create table public.gvo_assistant_runs (
  receipt uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.gvo_assistant_workspaces(order_id) on delete restrict,
  request_key uuid not null,
  operation text not null check (operation in ('ask','callback')),
  question text not null check (char_length(question) between 1 and 240),
  outcome text not null check (outcome in ('answered','needs_callback','callback_queued')),
  answer text,
  contact_email text,
  created_at timestamptz not null default now(),
  unique (order_id, request_key),
  check ((outcome = 'answered') = (answer is not null)),
  check ((outcome = 'callback_queued') = (contact_email is not null))
);
create index gvo_assistant_runs_list_idx on public.gvo_assistant_runs(order_id, created_at desc);

alter table public.gvo_assistant_workspaces enable row level security;
alter table public.gvo_assistant_faqs enable row level security;
alter table public.gvo_assistant_runs enable row level security;
revoke all on public.gvo_assistant_workspaces, public.gvo_assistant_faqs, public.gvo_assistant_runs
  from public, anon, authenticated;
grant select on public.gvo_assistant_workspaces, public.gvo_assistant_faqs, public.gvo_assistant_runs to authenticated;
create policy gvo_assistant_workspace_owner on public.gvo_assistant_workspaces for select to authenticated
  using (owner_id = (select auth.uid()) and tenant_id = public.current_tenant_id());
create policy gvo_assistant_faq_owner on public.gvo_assistant_faqs for select to authenticated
  using (exists (select 1 from public.gvo_assistant_workspaces w where w.order_id = gvo_assistant_faqs.order_id));
create policy gvo_assistant_run_owner on public.gvo_assistant_runs for select to authenticated
  using (exists (select 1 from public.gvo_assistant_workspaces w where w.order_id = gvo_assistant_runs.order_id));

create function gvo_pilot_private.website_assistant(
  p_order_id uuid, p_action text, p_prompt text, p_answer text,
  p_request_key uuid, p_email text, p_allow_callback boolean
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_tenant uuid;
  v_question text := btrim(coalesce(p_prompt, ''));
  v_normalized text := btrim(lower(regexp_replace(v_question, '[[:space:]]+', ' ', 'g')));
  v_email text;
  v_answer text;
  v_run public.gvo_assistant_runs%rowtype;
begin
  if v_actor is null or p_order_id is null then
    return jsonb_build_object('status','unavailable');
  end if;
  -- Lock the verified source rows until the operation commits. Refunded/voided,
  -- expired, mismatched or unvouched legacy rows do not grant access.
  select o.tenant_id into v_tenant
  from public.service_orders o
  join public.profiles p on p.id = v_actor and p.tenant_id = o.tenant_id
  join public.services s on s.id = o.service_id and s.tenant_id = o.tenant_id
  join gvo_pilot_private.verified_check_receipts r on r.order_id = o.id and r.owner_id = v_actor and r.tenant_id = o.tenant_id
  join public.invoices i on i.id = r.invoice_id and i.user_id = v_actor and i.tenant_id = o.tenant_id
    and i.related_type = 'service_order' and i.related_id = o.id
  where o.id = p_order_id and o.user_id = v_actor and o.status in ('in_progress','active')
    and s.active and s.category = 'ai_assistant' and s.slug in ('ai-assistant-starter','ai-assistant-pro')
    and r.amount_cents = i.amount_cents and i.amount_cents = s.base_price_cents
    and i.status = 'paid' and i.paid_at is not null and i.payment_method = 'check' and i.currency = 'usd'
    and r.verified_at > now() - interval '32 days'
  order by r.verified_at desc limit 1 for share of o,p,s,i;
  if v_tenant is null then return jsonb_build_object('status','unavailable'); end if;
  if p_action = 'activate' then
    insert into public.gvo_assistant_workspaces(order_id,tenant_id,owner_id)
    values (p_order_id,v_tenant,v_actor) on conflict (order_id) do nothing;
  end if;
  if not exists (select 1 from public.gvo_assistant_workspaces w where w.order_id = p_order_id
      and w.tenant_id = v_tenant and w.owner_id = v_actor) then
    return jsonb_build_object('status','setup');
  end if;
  if p_action in ('status','activate') then return jsonb_build_object('status','ready'); end if;
  if v_normalized = '' or char_length(v_question) not between 1 and 240 then
    raise exception 'Enter a question of 1–240 characters.' using errcode = '22023';
  end if;
  if p_action = 'approve_faq' then
    v_answer := btrim(coalesce(p_answer, ''));
    if char_length(v_answer) not between 1 and 1200 then
      raise exception 'Enter an approved answer of 1–1200 characters.' using errcode = '22023';
    end if;
    insert into public.gvo_assistant_faqs(order_id,normalized_question,question,answer)
    values (p_order_id,v_normalized,v_question,v_answer)
    on conflict (order_id, normalized_question) do update
      set question=excluded.question, answer=excluded.answer, approved_at=now();
    return jsonb_build_object('status','faq_saved');
  end if;
  if p_action is null or p_action not in ('ask','callback') or p_request_key is null then
    raise exception 'Unsupported workspace action or missing request key.' using errcode = '22023';
  end if;
  if p_action = 'callback' then
    v_email := lower(btrim(coalesce(p_email,'')));
    if p_allow_callback is distinct from true or char_length(v_email) > 254
      or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
      raise exception 'A valid email and callback permission are required.' using errcode = '22023';
    end if;
  else
    select f.answer into v_answer from public.gvo_assistant_faqs f
      where f.order_id=p_order_id and f.normalized_question=v_normalized;
  end if;
  insert into public.gvo_assistant_runs(order_id,request_key,operation,question,outcome,answer,contact_email)
  values (p_order_id,p_request_key,p_action,v_question,
    case when p_action='callback' then 'callback_queued' when v_answer is not null then 'answered' else 'needs_callback' end,
    v_answer,v_email)
  on conflict (order_id, request_key) do nothing returning * into v_run;
  if v_run.receipt is null then
    select * into v_run from public.gvo_assistant_runs where order_id=p_order_id and request_key=p_request_key;
  end if;
  if v_run.receipt is null or v_run.operation <> p_action or v_run.question <> v_question
    or v_run.contact_email is distinct from v_email then
    raise exception 'This request key was used for another operation.' using errcode = '22023';
  end if;
  return jsonb_build_object('status','saved','outcome',v_run.outcome,'answer',v_run.answer,'receipt',v_run.receipt);
end $$;
revoke all on function gvo_pilot_private.website_assistant(uuid,text,text,text,uuid,text,boolean) from public, anon, authenticated;
grant execute on function gvo_pilot_private.website_assistant(uuid,text,text,text,uuid,text,boolean) to authenticated;

-- The Data API exposes only this invoker wrapper; privileged worker lives in
-- a non-exposed schema and takes identity exclusively from the authenticated JWT.
create function public.gvo_website_assistant(
  p_order_id uuid, p_action text, p_prompt text default null, p_answer text default null,
  p_request_key uuid default null, p_email text default null, p_allow_callback boolean default false
) returns jsonb language sql security invoker set search_path = '' as $$
  select gvo_pilot_private.website_assistant(p_order_id,p_action,p_prompt,p_answer,p_request_key,p_email,p_allow_callback);
$$;
revoke all on function public.gvo_website_assistant(uuid,text,text,text,uuid,text,boolean) from public, anon, authenticated;
grant execute on function public.gvo_website_assistant(uuid,text,text,text,uuid,text,boolean) to authenticated;
commit;
