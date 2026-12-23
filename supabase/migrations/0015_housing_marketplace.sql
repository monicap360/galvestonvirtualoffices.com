-- Additive GVO housing schema. Version 0015 reserved above existing 0012 and draft 0012–0014 billing guards.
-- Deployment order: app contact intake may ship independently. Keep public billing and upload UI disabled
-- until this migration and verified PayPal/Storage handoffs are tested on the dedicated GVO project.
begin;

create table public.housing_listings (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null references public.tenants(id) on delete cascade,
 owner_id uuid not null references public.profiles(id) on delete restrict,
 slug text not null check (slug ~ '^[a-z0-9][a-z0-9-]{1,79}$'),
 title text not null check (length(btrim(title)) between 3 and 100),
 description text not null check (length(btrim(description)) between 8 and 3000),
 city text not null check (length(btrim(city)) between 2 and 80),
 region text not null check (region ~ '^[A-Z]{2}$'),
 bedrooms smallint not null check (bedrooms between 0 and 20),
 bathrooms numeric(4,1) not null check (bathrooms between 0.5 and 20),
 max_guests smallint not null check (max_guests between 1 and 50),
 minimum_nights smallint not null default 30 check (minimum_nights between 30 and 365),
 monthly_rate_cents integer check (monthly_rate_cents between 100 and 10000000),
 amenities text[] not null default '{}' check (cardinality(amenities) <= 40),
 allows_pets_by_approval boolean not null default false,
 exact_address text check (length(exact_address) <= 300),
 moderation_state text not null default 'draft' check (moderation_state in ('draft','in_review','approved','suspended','archived')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(tenant_id, slug),
 unique(tenant_id, id),
 unique(tenant_id, id, owner_id)
);
create index housing_listings_owner_idx on public.housing_listings(owner_id, tenant_id);
create trigger housing_listings_updated before update on public.housing_listings
 for each row execute function public.set_updated_at();

create table public.housing_media (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null,
 listing_id uuid not null,
 storage_path text not null unique check (length(storage_path) between 5 and 400),
 alt_text text not null check (length(btrim(alt_text)) between 3 and 180),
 public_path text check (public_path ~ '^/housing-media/[a-zA-Z0-9_/-]+[.](avif|webp|jpg|jpeg|png)$' and length(public_path) <= 400),
 approved boolean not null default false,
 sort_order smallint not null default 0 check (sort_order between 0 and 99),
 created_at timestamptz not null default now(),
 foreign key (tenant_id, listing_id) references public.housing_listings(tenant_id,id) on delete cascade,
 check (not approved or public_path is not null)
);
create index housing_media_listing_idx on public.housing_media(tenant_id,listing_id,sort_order,id);

create table public.housing_memberships (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null,
 listing_id uuid not null unique,
 owner_id uuid not null,
 provider_mode text not null check (provider_mode in ('sandbox','live')),
 provider_subscription_id text check (length(provider_subscription_id) between 3 and 100),
 provider_plan_id text not null check (length(provider_plan_id) between 3 and 100),
 expected_amount_cents integer not null check (expected_amount_cents between 1 and 10000000),
 billing_interval text not null check (billing_interval in ('month','year')),
 currency text not null default 'USD' check (currency = 'USD'),
 state text not null default 'pending' check (state in ('pending','active','suspended','canceled','reversed')),
 paid_through timestamptz,
 last_payment_verified_at timestamptz,
 last_provider_event_at timestamptz,
 created_at timestamptz not null default now(),
 foreign key (tenant_id, listing_id, owner_id) references public.housing_listings(tenant_id,id,owner_id) on delete restrict,
 unique(provider_mode,provider_subscription_id),
 unique(tenant_id,id),
 check (state <> 'active' or (paid_through is not null and last_payment_verified_at is not null and provider_subscription_id is not null))
);
create table public.housing_membership_events (
 provider_mode text not null check (provider_mode in ('sandbox','live')),
 provider_event_id text not null check (length(provider_event_id) between 1 and 160),
 tenant_id uuid not null,
 membership_id uuid not null,
 provider_payment_id text check (length(provider_payment_id) between 1 and 160),
 kind text not null check (kind in ('paid','activated','suspended','canceled','reversed')),
 provider_created_at timestamptz not null,
 received_at timestamptz not null default now(),
 primary key(provider_mode,provider_event_id),
 unique(provider_mode,provider_payment_id),
 foreign key (tenant_id,membership_id) references public.housing_memberships(tenant_id,id) on delete restrict
);
create index housing_events_membership_idx on public.housing_membership_events(tenant_id,membership_id);

-- Marketing snapshot contains only fields intentionally safe for public display.
-- Expiration and draft/review status remain server-only. No owner ID, exact address, email or payment fields are projected.
create table public.housing_listing_publications (
 listing_id uuid primary key,
 tenant_id uuid not null,
 slug text not null,
 title text not null,
 description text not null,
 city text not null,
 region text not null,
 bedrooms smallint not null,
 bathrooms numeric(4,1) not null,
 max_guests smallint not null,
 minimum_nights smallint not null,
 monthly_rate_cents integer,
 amenities text[] not null,
 allows_pets_by_approval boolean not null,
 photos jsonb not null,
 visible_until timestamptz not null,
 published_at timestamptz not null default now(),
 unique(tenant_id,slug),
 foreign key (tenant_id,listing_id) references public.housing_listings(tenant_id,id) on delete cascade
);
create view public.housing_directory with (security_invoker=true) as
 select listing_id,tenant_id,slug,title,description,city,region,bedrooms,bathrooms,max_guests,minimum_nights,
        monthly_rate_cents,amenities,allows_pets_by_approval,photos,published_at
 from public.housing_listing_publications;

create table public.housing_availability_blocks (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null,
 listing_id uuid not null,
 start_on date not null,
 end_on date not null,
 created_at timestamptz not null default now(),
 foreign key (tenant_id,listing_id) references public.housing_listings(tenant_id,id) on delete cascade,
 check (end_on > start_on)
);
create index housing_availability_listing_dates on public.housing_availability_blocks(tenant_id,listing_id,start_on,end_on);

create table public.housing_booking_requests (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null,
 listing_id uuid not null,
 requester_name text not null check (length(btrim(requester_name)) between 2 and 120),
 requester_email text not null check (length(requester_email) between 3 and 254 and requester_email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
 start_on date not null,
 end_on date not null,
 guest_count smallint not null check (guest_count between 1 and 50),
 pets boolean not null default false,
 notes text check (length(notes) <= 1200),
 state text not null default 'submitted' check(state in ('submitted','reviewing','quoted','declined','withdrawn')),
 created_at timestamptz not null default now(),
 foreign key (tenant_id,listing_id) references public.housing_listings(tenant_id,id) on delete restrict,
 check (end_on > start_on)
);
create index housing_requests_listing_idx on public.housing_booking_requests(tenant_id,listing_id,created_at desc);

alter table public.housing_listings enable row level security;
alter table public.housing_media enable row level security;
alter table public.housing_memberships enable row level security;
alter table public.housing_membership_events enable row level security;
alter table public.housing_listing_publications enable row level security;
alter table public.housing_availability_blocks enable row level security;
alter table public.housing_booking_requests enable row level security;

revoke all on public.housing_listings,public.housing_media,public.housing_memberships,public.housing_membership_events,
 public.housing_listing_publications,public.housing_directory,public.housing_availability_blocks,public.housing_booking_requests
 from public,anon,authenticated;
grant all on public.housing_listings,public.housing_media,public.housing_memberships,public.housing_membership_events,
 public.housing_listing_publications,public.housing_availability_blocks,public.housing_booking_requests
 to service_role;
grant select(id,active) on public.tenants to service_role,anon,authenticated;
grant select on public.housing_directory to service_role,anon,authenticated;
grant select(listing_id,tenant_id,slug,title,description,city,region,bedrooms,bathrooms,max_guests,minimum_nights,
 monthly_rate_cents,amenities,allows_pets_by_approval,photos,published_at) on public.housing_listing_publications to anon,authenticated;
grant select on public.housing_listings,public.housing_media,public.housing_availability_blocks,public.housing_booking_requests to authenticated;
grant update(title,description,city,region,bedrooms,bathrooms,max_guests,minimum_nights,monthly_rate_cents,amenities,
 allows_pets_by_approval) on public.housing_listings to authenticated;

-- Provisioning and tenant assignment are server-only. Do not depend on mutable profile metadata or staff flags.
create policy housing_owner_read on public.housing_listings for select to authenticated using(owner_id=(select auth.uid()));
create policy housing_owner_draft_edit on public.housing_listings for update to authenticated
 using(owner_id=(select auth.uid()) and moderation_state='draft')
 with check(owner_id=(select auth.uid()) and moderation_state='draft');
create policy housing_owner_media_read on public.housing_media for select to authenticated using(exists(
 select 1 from public.housing_listings l where l.id=listing_id and l.owner_id=(select auth.uid())));
create policy housing_owner_blocks_read on public.housing_availability_blocks for select to authenticated using(exists(
 select 1 from public.housing_listings l where l.id=listing_id and l.owner_id=(select auth.uid())));
create policy housing_owner_requests_read on public.housing_booking_requests for select to authenticated using(exists(
 select 1 from public.housing_listings l where l.id=listing_id and l.owner_id=(select auth.uid())));
create policy housing_live_directory on public.housing_listing_publications for select to anon,authenticated
 using(visible_until > now() and exists(select 1 from public.tenants t where t.id=tenant_id and t.active));

-- Server refresh after moderation, approved media changes, or a verified billing-state update.
create function public.refresh_housing_publication(p_tenant_id uuid,p_listing_id uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare l public.housing_listings%rowtype; m public.housing_memberships%rowtype; p jsonb;
begin
 select * into l from public.housing_listings where id=p_listing_id and tenant_id=p_tenant_id for update;
 if not found then return false; end if;
 select * into m from public.housing_memberships where listing_id=l.id and tenant_id=l.tenant_id;
 select jsonb_agg(jsonb_build_object('path',public_path,'alt',alt_text) order by sort_order,id) into p
 from public.housing_media where tenant_id=l.tenant_id and listing_id=l.id and approved;
 if l.moderation_state <> 'approved' or m.state is distinct from 'active' or m.provider_mode is distinct from 'live'
    or m.last_payment_verified_at is null or m.paid_through is null or m.paid_through <= now()
    or p is null or not exists(select 1 from public.tenants t where t.id=l.tenant_id and t.active) then
   delete from public.housing_listing_publications where listing_id=l.id;
   return false;
 end if;
 insert into public.housing_listing_publications(listing_id,tenant_id,slug,title,description,city,region,bedrooms,bathrooms,
   max_guests,minimum_nights,monthly_rate_cents,amenities,allows_pets_by_approval,photos,visible_until)
 values(l.id,l.tenant_id,l.slug,l.title,l.description,l.city,l.region,l.bedrooms,l.bathrooms,l.max_guests,l.minimum_nights,
   l.monthly_rate_cents,l.amenities,l.allows_pets_by_approval,p,m.paid_through)
 on conflict(listing_id) do update set slug=excluded.slug,title=excluded.title,description=excluded.description,
   city=excluded.city,region=excluded.region,bedrooms=excluded.bedrooms,bathrooms=excluded.bathrooms,max_guests=excluded.max_guests,
   minimum_nights=excluded.minimum_nights,monthly_rate_cents=excluded.monthly_rate_cents,amenities=excluded.amenities,
   allows_pets_by_approval=excluded.allows_pets_by_approval,photos=excluded.photos,visible_until=excluded.visible_until;
 return true;
end $$;
revoke all on function public.refresh_housing_publication(uuid,uuid) from public,anon,authenticated;
grant execute on function public.refresh_housing_publication(uuid,uuid) to service_role;

-- Refresh immediately when privileged review changes the public snapshot's eligibility.
create function public.housing_review_changed()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='DELETE' then
   perform public.refresh_housing_publication(old.tenant_id,old.listing_id);
 elsif tg_table_name='housing_listings' then
   perform public.refresh_housing_publication(new.tenant_id,new.id);
 else
   if tg_op='UPDATE' and (old.tenant_id,old.listing_id) is distinct from (new.tenant_id,new.listing_id) then
     perform public.refresh_housing_publication(old.tenant_id,old.listing_id);
   end if;
   perform public.refresh_housing_publication(new.tenant_id,new.listing_id);
 end if;
 return null;
end $$;
revoke all on function public.housing_review_changed() from public,anon,authenticated;
create trigger housing_listing_review_refresh after update of moderation_state on public.housing_listings
 for each row when (old.moderation_state is distinct from new.moderation_state) execute function public.housing_review_changed();
create trigger housing_media_review_refresh after insert or update or delete on public.housing_media
 for each row execute function public.housing_review_changed();

-- Only call after independently verifying the authoritative PayPal event AND same merchant/tenant,
-- subscription, seller/payee, capture status, gross amount and applicable covered period.
create function public.record_housing_membership_event(
 p_tenant_id uuid,p_membership_id uuid,p_provider_event_id text,p_provider_subscription_id text,
 p_provider_plan_id text,p_provider_mode text,p_event_kind text,p_provider_created_at timestamptz,
 p_paid_through timestamptz default null,p_paid_amount_cents integer default null,p_currency text default null,
 p_provider_payment_id text default null)
returns text language plpgsql security invoker set search_path='' as $$
declare m public.housing_memberships%rowtype;
begin
 select * into m from public.housing_memberships where id=p_membership_id and tenant_id=p_tenant_id for update;
 if not found or m.provider_subscription_id is null or m.provider_subscription_id is distinct from p_provider_subscription_id
    or m.provider_plan_id is distinct from p_provider_plan_id or m.provider_mode is distinct from p_provider_mode then
   raise exception 'Membership, tenant, plan or provider subscription mismatch';
 end if;
 if p_event_kind is null or p_event_kind not in ('paid','activated','suspended','canceled','reversed')
    or p_provider_created_at is null or p_provider_created_at > now()+interval '5 minutes' then
   raise exception 'Unsupported membership event or timestamp';
 end if;
 if p_event_kind='paid' and (p_paid_amount_cents is distinct from m.expected_amount_cents or p_currency is distinct from m.currency
    or p_provider_payment_id is null or p_paid_through is null or p_paid_through <= now()) then
   raise exception 'Verified payment amount or currency, payment ID, or paid period does not match';
 end if;
 insert into public.housing_membership_events(provider_mode,provider_event_id,tenant_id,membership_id,provider_payment_id,kind,provider_created_at)
 values(p_provider_mode,p_provider_event_id,p_tenant_id,p_membership_id,case when p_event_kind='paid' then p_provider_payment_id end,
   p_event_kind,p_provider_created_at)
 on conflict do nothing;
 if not found then return 'duplicate'; end if;
 if p_event_kind='paid' and (m.state in ('canceled','reversed') or
   (m.last_provider_event_at is not null and p_provider_created_at <= m.last_provider_event_at)) then
   return 'stale';
 end if;
 if p_event_kind in ('suspended','canceled','reversed') and
    m.last_provider_event_at is not null and p_provider_created_at < m.last_provider_event_at then
   return 'stale';
 end if;
 -- A subscription activation event alone is not evidence of a settled charge.
 if p_event_kind='paid' then
   update public.housing_memberships set state='active',paid_through=greatest(paid_through,p_paid_through),
    last_payment_verified_at=now(),last_provider_event_at=p_provider_created_at where id=m.id;
 elsif p_event_kind in ('suspended','canceled','reversed') then
   update public.housing_memberships set state=p_event_kind,paid_through=null,last_provider_event_at=p_provider_created_at where id=m.id;
 end if;
 perform public.refresh_housing_publication(p_tenant_id,m.listing_id);
 return 'applied';
end $$;
revoke all on function public.record_housing_membership_event(uuid,uuid,text,text,text,text,text,timestamptz,timestamptz,integer,text,text) from public,anon,authenticated;
grant execute on function public.record_housing_membership_event(uuid,uuid,text,text,text,text,text,timestamptz,timestamptz,integer,text,text) to service_role;

-- Server-only API: resolve tenant from trusted domain routing, throttle, then validate request.
-- Creates an inquiry; cannot reserve inventory or take money. Review availability again before a quote/confirmation.
create function public.submit_housing_booking_request(
 p_tenant_id uuid,p_listing_id uuid,p_name text,p_email text,p_start_on date,p_end_on date,p_guest_count integer,
 p_pets boolean default false,p_notes text default null)
returns uuid language plpgsql security invoker set search_path='' as $$
declare available public.housing_listing_publications%rowtype; request_id uuid;
begin
 perform 1 from public.housing_listings where tenant_id=p_tenant_id and id=p_listing_id for update;
 select * into available from public.housing_listing_publications
 where tenant_id=p_tenant_id and listing_id=p_listing_id and visible_until>now()
   and exists(select 1 from public.tenants t where t.id=p_tenant_id and t.active);
 if not found then raise exception 'Listing is not published'; end if;
 if p_start_on is null or p_end_on is null or p_start_on < current_date or p_end_on-p_start_on < available.minimum_nights then
   raise exception 'Dates are not valid or below the minimum stay';
 end if;
 if p_guest_count is null or p_guest_count < 1 or p_guest_count > available.max_guests then
   raise exception 'Guest count exceeds occupancy';
 end if;
 if p_pets and not available.allows_pets_by_approval then raise exception 'Pets not accepted for this listing'; end if;
 if exists(select 1 from public.housing_availability_blocks b where b.tenant_id=p_tenant_id and b.listing_id=p_listing_id
   and b.start_on<p_end_on and b.end_on>p_start_on) then raise exception 'Selected dates are unavailable'; end if;
 insert into public.housing_booking_requests(tenant_id,listing_id,requester_name,requester_email,start_on,end_on,guest_count,pets,notes)
 values(p_tenant_id,p_listing_id,btrim(p_name),lower(btrim(p_email)),p_start_on,p_end_on,p_guest_count,coalesce(p_pets,false),p_notes)
 returning id into request_id;
 return request_id;
end $$;
revoke all on function public.submit_housing_booking_request(uuid,uuid,text,text,date,date,integer,boolean,text) from public,anon,authenticated;
grant execute on function public.submit_housing_booking_request(uuid,uuid,text,text,date,date,integer,boolean,text) to service_role;

comment on view public.housing_directory is 'Public safe read projection. Query by trusted tenant_id and slug. Billing expiration is enforced by the underlying RLS policy.';
comment on function public.record_housing_membership_event is 'Service-only membership event sync. Requires server-verified and tenant-bound provider data; not a provider verification endpoint.';

commit;
