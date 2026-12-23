const { PGlite } = await import(process.env.PGLITE_MODULE ?? "@electric-sql/pglite");
import {readFile} from "node:fs/promises";
import assert from "node:assert/strict";

const db=new PGlite();
const run=q=>db.exec(q), rows=async q=>(await db.query(q)).rows;
const t="20000000-0000-4000-a000-000000000001", t2="20000000-0000-4000-a000-000000000002",
 u="20000000-0000-4000-a000-000000000003", v="20000000-0000-4000-a000-000000000004",
 listing="20000000-0000-4000-a000-000000000005";
const role=async(name,user="")=>run(`reset role; set role ${name}; select set_config('request.jwt.claim.sub','${user}',false);`);
await run(`create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create schema storage; create table storage.buckets (
 id text primary key,name text not null,public boolean not null default false,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(),bucket_id text not null references storage.buckets(id),
 name text not null,unique(bucket_id,name));
alter table storage.objects enable row level security;
grant usage on schema auth,storage,public to anon,authenticated,service_role;
grant all on storage.objects to anon,authenticated,service_role;
-- Model unrelated permissive policies already installed in an existing Storage project.
create policy fixture_open on storage.objects for all to anon,authenticated using(true) with check(true);
insert into storage.buckets(id,name,public) values ('unrelated','unrelated',true);
insert into storage.objects(bucket_id,name) values ('unrelated','public-art.jpg');`);
await run(await readFile("supabase/migrations/0001_init.sql","utf8"));
await run(await readFile("supabase/migrations/0015_housing_marketplace.sql","utf8"));
if(!process.argv.includes("--baseline")) await run(await readFile("supabase/migrations/0017_housing_private_media.sql","utf8"));

assert.ok((await rows("select to_regprocedure('public.issue_housing_media_slot(uuid,uuid,uuid,text,text)') as rpc"))[0].rpc,
 "Trusted media slot RPC missing");
await run(`insert into public.tenants(id,slug,name) values ('${t}','fixture','Fixture'),('${t2}','another','Another');
insert into auth.users values ('${u}','host@example.invalid','{"tenant_id":"${t}"}'),('${v}','other@example.invalid','{"tenant_id":"${t2}"}');
insert into public.housing_listings(id,tenant_id,owner_id,slug,title,description,city,region,bedrooms,bathrooms,max_guests)
values ('${listing}','${t}','${u}','fixture-draft','Draft home','Synthetic example only','Galveston','TX',2,1,4);`);
assert.deepEqual(await rows("select id,public from storage.buckets where id like 'housing-%' order by id"),
 [{id:"housing-display",public:false},{id:"housing-originals",public:false}]);
const issue=(ext="jpg",owner=u,tenant=t)=>`select * from public.issue_housing_media_slot('${tenant}','${listing}','${owner}','${ext}','Example room')`;
const provision=(owner=u,tenant=t)=>`select public.provision_housing_membership('${tenant}','${listing}','${owner}','month','live') as membership_id`;
await role("authenticated",u);await assert.rejects(rows(issue()),/permission denied/);
await assert.rejects(rows(provision()),/permission denied/);
await role("service_role");
await assert.rejects(rows(issue("gif")),/extension/);
await assert.rejects(rows(issue("jpg",v)),/draft listing/);
await assert.rejects(rows(issue("jpg",u,t2)),/draft listing/);
const [{media_id,object_path}]=await rows(issue());
const [{object_path:expired}]=await rows(issue("png"));
await run(`update public.housing_media set upload_expires_at=now()-interval '1 minute' where storage_path='${expired}'`);
const upload=(path=object_path,bucket="housing-originals")=>`insert into storage.objects(bucket_id,name) values ('${bucket}','${path}')`;
await role("authenticated",v);await assert.rejects(run(upload()),/row-level security/);
await role("anon");await assert.rejects(run(upload()),/row-level security/);
await role("authenticated",u);await assert.rejects(run(upload(expired)),/row-level security/);
await assert.rejects(run(upload(object_path.replace("jpg","png"))),/row-level security/);
await assert.rejects(run(upload(object_path,"housing-display")),/row-level security/);
await run(upload());
const ownR=await rows("select name from storage.objects order by name");
assert.deepEqual(ownR,[{name:"public-art.jpg"}],"Owner must not be able to sign raw objects");
assert.equal((await rows(`delete from storage.objects where name='${object_path}' returning name`)).length,0);
assert.equal((await rows(`update storage.objects set name='replace.jpg' where name='${object_path}' returning name`)).length,0);
await role("service_role");
const approve=`select public.approve_housing_media('${t}','${listing}','${media_id}')`;
const resolve=`select public.resolve_housing_public_media('${t}','${media_id}') as path`;
await assert.rejects(rows(approve),/Sanitized display object/);
const display=`${t}/${listing}/${media_id}.webp`;
await run(upload(display,"housing-display"));
await assert.rejects(rows(approve),/review/);
await assert.rejects(rows(provision()),/pricing/);
await run(`insert into public.housing_membership_catalog(tenant_id,provider_mode,billing_interval,provider_plan_id,amount_cents,active)
 values ('${t}','live','month','P-FIXTURE',1900,true)`);
await assert.rejects(rows(provision(v)),/ownership/);
const [{membership_id}]=await rows(provision());
assert.equal((await rows(provision()))[0].membership_id,membership_id);
assert.deepEqual((await rows(`select expected_amount_cents,provider_plan_id from public.housing_memberships where id='${membership_id}'`))[0],
 {expected_amount_cents:1900,provider_plan_id:"P-FIXTURE"});
await run(`update public.housing_listings set moderation_state='in_review' where id='${listing}'`);
await rows(approve);
assert.equal((await rows(resolve))[0].path,null);
await run(`update public.housing_listings set moderation_state='approved' where id='${listing}';
 update public.housing_memberships set provider_subscription_id='I-FIXTURE' where id='${membership_id}'`);
await rows(`select public.record_housing_membership_event('${t}','${membership_id}','fixture-paid','I-FIXTURE','P-FIXTURE','live',
 'paid',now(),now()+interval '29 days',1900,'USD','fixture-sale')`);
assert.equal((await rows(resolve))[0].path,display);
await role("anon");
assert.deepEqual(await rows("select name from storage.objects order by name"),[{name:"public-art.jpg"}]);
await assert.rejects(rows(resolve),/permission denied/);
assert.equal((await rows("select photos from public.housing_directory"))[0].photos[0].path,`/housing-media/${media_id}.webp`);
await role("service_role");
await run(`update public.housing_media set approved=false where id='${media_id}'`);
assert.equal((await rows(resolve))[0].path,null);
await db.close();
console.log("Private media slot immutability, existing bucket compatibility, trusted pricing, and paid-only sanitized media passed against a SQL fixture.");
