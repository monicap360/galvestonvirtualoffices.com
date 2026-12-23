-- GVO private housing image intake; requires 0015_housing_marketplace.sql.
-- Keep the house directory/page and checkout release switches off until verified on GVO staging.
begin;

alter table public.housing_media add column upload_expires_at timestamptz;
alter table public.housing_media add column display_storage_path text;
alter table public.housing_media add constraint housing_display_asset_path check (
 display_storage_path is null or display_storage_path =
   tenant_id::text || '/' || listing_id::text || '/' || id::text || '.webp'
);
alter table public.housing_media add constraint housing_private_slot_publish_requires_display check (
 upload_expires_at is null or not approved or
 (display_storage_path is not null and public_path = '/housing-media/' || id::text || '.webp')
);

-- Private buckets. Do not overwrite pre-existing buckets if their configuration is unsafe.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values ('housing-originals','housing-originals',false,10485760,array['image/jpeg','image/png','image/webp']),
        ('housing-display','housing-display',false,4194304,array['image/webp'])
 on conflict(id) do nothing;
do $$
begin
 if not exists(select 1 from storage.buckets where id='housing-originals' and name=id and not public
   and file_size_limit=10485760 and allowed_mime_types @> array['image/jpeg','image/png','image/webp']
   and allowed_mime_types <@ array['image/jpeg','image/png','image/webp'])
 or not exists(select 1 from storage.buckets where id='housing-display' and name=id and not public
   and file_size_limit=4194304 and allowed_mime_types=array['image/webp']) then
  raise exception 'Existing housing storage bucket configuration requires owner review';
 end if;
end $$;

create schema housing_storage_private;
revoke all on schema housing_storage_private from public,anon,authenticated;
grant usage on schema housing_storage_private to authenticated;

-- A narrow owner-and-path predicate, not an exposed RPC. Existing RLS remains on every housing table.
create function housing_storage_private.can_upload_original(p_object_path text)
returns boolean language sql stable security definer set search_path='' as $$
 select (select auth.uid()) is not null and exists(
  select 1 from public.housing_media m
  join public.housing_listings l on l.id=m.listing_id and l.tenant_id=m.tenant_id
  join public.tenants t on t.id=l.tenant_id
  where m.storage_path=p_object_path and m.upload_expires_at>now() and not m.approved
    and l.owner_id=(select auth.uid()) and l.moderation_state='draft' and t.active
 );
$$;
revoke all on function housing_storage_private.can_upload_original(text) from public,anon,authenticated;
grant execute on function housing_storage_private.can_upload_original(text) to authenticated;

-- Restrictive policies also protect these buckets if other permissive project policies exist.
-- No raw downloads, signed URL creation, overwritten uploads, or deletion by application clients.
create policy gvo_housing_private_read on storage.objects as restrictive
 for select to anon,authenticated using(bucket_id not in ('housing-originals','housing-display'));
create policy gvo_housing_private_update on storage.objects as restrictive
 for update to anon,authenticated using(bucket_id not in ('housing-originals','housing-display'))
 with check(bucket_id not in ('housing-originals','housing-display'));
create policy gvo_housing_private_delete on storage.objects as restrictive
 for delete to anon,authenticated using(bucket_id not in ('housing-originals','housing-display'));
create policy gvo_housing_no_anon_upload on storage.objects as restrictive
 for insert to anon with check(bucket_id not in ('housing-originals','housing-display'));
create policy gvo_housing_only_original_slot on storage.objects as restrictive
 for insert to authenticated with check(bucket_id not in ('housing-originals','housing-display') or
   (bucket_id='housing-originals' and housing_storage_private.can_upload_original(name)));
create policy gvo_housing_owned_slot_upload on storage.objects
 for insert to authenticated with check(bucket_id='housing-originals' and housing_storage_private.can_upload_original(name));

-- Only a trusted server that authenticated the owner and resolved the tenant from domain routing may issue slots.
create function public.issue_housing_media_slot(
 p_tenant_id uuid,p_listing_id uuid,p_owner_id uuid,p_extension text,p_alt_text text)
returns table(media_id uuid,object_path text) language plpgsql security invoker set search_path='' as $$
declare asset_id uuid:=gen_random_uuid(); asset_path text;
begin
 if p_extension is null or p_extension not in ('jpg','png','webp') then raise exception 'Invalid image extension'; end if;
 perform 1 from public.housing_listings l join public.tenants t on t.id=l.tenant_id
 where l.tenant_id=p_tenant_id and l.id=p_listing_id and l.owner_id=p_owner_id
   and l.moderation_state='draft' and t.active for update of l;
 if not found then raise exception 'Upload requires your own active tenant draft listing'; end if;
 if (select count(*) from public.housing_media m where m.tenant_id=p_tenant_id and m.listing_id=p_listing_id
     and (m.upload_expires_at is null or m.upload_expires_at>now() or exists(
      select 1 from storage.objects o where o.bucket_id='housing-originals' and o.name=m.storage_path)))>=15 then
   raise exception 'This listing reached its 15-photo limit';
 end if;
 asset_path:=p_tenant_id::text || '/' || p_listing_id::text || '/' || asset_id::text || '.' || p_extension;
 insert into public.housing_media(id,tenant_id,listing_id,storage_path,alt_text,upload_expires_at)
 values(asset_id,p_tenant_id,p_listing_id,asset_path,btrim(p_alt_text),now()+interval '15 minutes');
 return query select asset_id,asset_path;
end $$;
revoke all on function public.issue_housing_media_slot(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.issue_housing_media_slot(uuid,uuid,uuid,text,text) to service_role;

-- Metadata registration only: server decodes/re-encodes a bounded WebP, removes EXIF/GPS, writes to the
-- private display bucket, and checks the image/caption for disclosure. Do not call this on a mere upload success.
create function public.approve_housing_media(p_tenant_id uuid,p_listing_id uuid,p_media_id uuid)
returns void language plpgsql security invoker set search_path='' as $$
declare m public.housing_media%rowtype; safe_path text; listing_state text;
begin
 select moderation_state into listing_state from public.housing_listings
 where tenant_id=p_tenant_id and id=p_listing_id for update;
 select * into m from public.housing_media where tenant_id=p_tenant_id and listing_id=p_listing_id and id=p_media_id for update;
 if not found or m.upload_expires_at is null or not exists(
   select 1 from storage.objects o where o.bucket_id='housing-originals' and o.name=m.storage_path
 ) then raise exception 'Original image is missing or was not uploaded through a trusted slot'; end if;
 safe_path:=p_tenant_id::text || '/' || p_listing_id::text || '/' || p_media_id::text || '.webp';
 if not exists(select 1 from storage.objects o where o.bucket_id='housing-display' and o.name=safe_path) then
   raise exception 'Sanitized display object has not been generated';
 end if;
 if listing_state is null or listing_state not in ('in_review','approved') then
   raise exception 'Listing must enter review before image approval';
 end if;
 update public.housing_media set approved=true,display_storage_path=safe_path,
    public_path='/housing-media/' || p_media_id::text || '.webp'
 where tenant_id=p_tenant_id and listing_id=p_listing_id and id=p_media_id;
end $$;
revoke all on function public.approve_housing_media(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.approve_housing_media(uuid,uuid,uuid) to service_role;

-- Resolve only the sanitized object for this active public listing, independent of the service role's RLS bypass.
-- Public proxy must stream image bytes, never redirect to a bucket URL or generate a long-lived public link.
create function public.resolve_housing_public_media(p_tenant_id uuid,p_media_id uuid)
returns text language sql stable security invoker set search_path='' as $$
 select m.display_storage_path
 from public.housing_media m
 join public.housing_listing_publications p on p.listing_id=m.listing_id and p.tenant_id=m.tenant_id
 join public.tenants t on t.id=p.tenant_id
 where m.id=p_media_id and m.tenant_id=p_tenant_id and m.approved and t.active and p.visible_until>now()
   and m.display_storage_path is not null
   and m.public_path='/housing-media/' || m.id::text || '.webp'
   and p.photos @> jsonb_build_array(jsonb_build_object('path',m.public_path))
   and exists(select 1 from storage.objects o where o.bucket_id='housing-display' and o.name=m.display_storage_path);
$$;
revoke all on function public.resolve_housing_public_media(uuid,uuid) from public,anon,authenticated;
grant execute on function public.resolve_housing_public_media(uuid,uuid) to service_role;

-- Canonical configuration only. No proposed prices or unverified merchant plans are seeded.
create table public.housing_membership_catalog (
 tenant_id uuid not null references public.tenants(id) on delete cascade,
 provider_mode text not null check(provider_mode in ('sandbox','live')),
 billing_interval text not null check(billing_interval in ('month','year')),
 provider_plan_id text not null check(length(provider_plan_id) between 3 and 100),
 amount_cents integer not null check(amount_cents between 1 and 10000000),
 currency text not null default 'USD' check(currency='USD'),
 active boolean not null default false,
 primary key(tenant_id,provider_mode,billing_interval)
);
alter table public.housing_membership_catalog enable row level security;
revoke all on public.housing_membership_catalog from public,anon,authenticated;
grant all on public.housing_membership_catalog to service_role;

create function public.provision_housing_membership(
 p_tenant_id uuid,p_listing_id uuid,p_owner_id uuid,p_billing_interval text,p_provider_mode text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare existing public.housing_memberships%rowtype; plan public.housing_membership_catalog%rowtype; membership_id uuid;
begin
 perform 1 from public.housing_listings l join public.tenants t on t.id=l.tenant_id
 where l.tenant_id=p_tenant_id and l.id=p_listing_id and l.owner_id=p_owner_id and t.active
    and l.moderation_state in ('draft','in_review','approved') for update of l;
 if not found then raise exception 'Membership listing ownership or tenant mismatch'; end if;
 select * into plan from public.housing_membership_catalog
 where tenant_id=p_tenant_id and provider_mode=p_provider_mode and billing_interval=p_billing_interval and active;
 if not found then raise exception 'Approved housing membership pricing is not configured'; end if;
 select * into existing from public.housing_memberships where tenant_id=p_tenant_id and listing_id=p_listing_id;
 if found then
   if existing.owner_id is distinct from p_owner_id or existing.provider_mode is distinct from plan.provider_mode
      or existing.billing_interval is distinct from plan.billing_interval or existing.provider_plan_id is distinct from plan.provider_plan_id
      or existing.expected_amount_cents is distinct from plan.amount_cents or existing.currency is distinct from plan.currency
      or existing.state not in ('pending','active') then
     raise exception 'Existing membership requires trusted staff reconciliation';
   end if;
   return existing.id;
 end if;
 insert into public.housing_memberships(tenant_id,listing_id,owner_id,provider_mode,provider_plan_id,
   billing_interval,expected_amount_cents,currency)
 values(p_tenant_id,p_listing_id,p_owner_id,plan.provider_mode,plan.provider_plan_id,plan.billing_interval,plan.amount_cents,plan.currency)
 returning id into membership_id;
 return membership_id;
end $$;
revoke all on function public.provision_housing_membership(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.provision_housing_membership(uuid,uuid,uuid,text,text) to service_role;

commit;
