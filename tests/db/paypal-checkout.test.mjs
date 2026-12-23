import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const {PGlite}=await import(process.env.PGLITE_MODULE??"@electric-sql/pglite");
const db=new PGlite();
await db.exec("create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb); create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;");
const initial=await readFile("supabase/migrations/0001_init.sql","utf8");
await db.exec(initial);
await db.exec(await readFile("supabase/migrations/0016_paypal_checkout.sql","utf8"));
const tenant="10000000-0000-4000-a000-000000000001",other="10000000-0000-4000-a000-000000000002";
const user="10000000-0000-4000-a000-000000000003",invoice="10000000-0000-4000-a000-000000000004";
const a="10000000-0000-4000-a000-000000000005",b="10000000-0000-4000-a000-000000000006";
await db.query("insert into public.tenants(id,slug,name) values ($1,'one','One'),($2,'two','Two')",[tenant,other]);
await db.query("insert into auth.users values ($1,'owner@example.invalid',$2)",[user,JSON.stringify({tenant_id:tenant})]);
await db.query("insert into public.invoices(id,tenant_id,user_id,reference,amount_cents) values ($1,$2,$3,'TEST-1',1900)",[invoice,tenant,user]);
await db.exec("set role service_role");
await db.query("insert into public.gvo_paypal_invoice_approvals(invoice_id,tenant_id,owner_id,amount_cents,approved_until) values ($1,$2,$3,1900,now()+interval '1 day')",[invoice,tenant,user]);
await db.query("insert into public.gvo_paypal_attempts(id,tenant_id,owner_id,invoice_id,kind,amount_cents,merchant_id,provider_order_id) values ($1,$2,$3,$4,'invoice',1900,'MERCHANT','ORDER_A')",[a,tenant,user,invoice]);
await assert.rejects(db.query("insert into public.gvo_paypal_attempts(id,tenant_id,owner_id,invoice_id,kind,amount_cents,merchant_id) values ($1,$2,$3,$4,'invoice',1900,'MERCHANT')",[b,tenant,user,invoice]),/unique/);
await db.query("insert into public.gvo_paypal_attempts(id,tenant_id,kind,amount_cents,merchant_id,provider_order_id) values ($1,$2,'technology',1900,'MERCHANT','ORDER_B')",[b,tenant]);
const capture=async({attempt=a,t=tenant,order="ORDER_A",id="CAPTURE_A",merchant="MERCHANT",cents=1900,currency="USD"}={})=>
  (await db.query("select public.record_gvo_paypal_sandbox_capture($1,$2,$3,$4,$5,$6,$7) as ok",[attempt,t,order,id,merchant,cents,currency])).rows[0].ok;
for(const override of [{t:other},{order:"ORDER_B"},{merchant:"WRONG"},{cents:1},{currency:"CAD"}]) assert.equal(await capture(override),false);
assert.equal(await capture(),true);
assert.equal(await capture(),true);
assert.equal(await capture({id:"OTHER_CAPTURE"}),false);
await assert.rejects(capture({attempt:b,order:"ORDER_B"}),/unique/);
await db.exec("reset role");
assert.equal((await db.query("select status from public.invoices where id=$1",[invoice])).rows[0].status,"awaiting_payment");
for(const role of ["anon","authenticated"]) {
  await db.exec("reset role; set role "+role);
  await assert.rejects(db.query("select * from public.gvo_paypal_attempts"),/permission denied/);
  await assert.rejects(capture(),/permission denied/);
}
await db.close();
console.log("PayPal SQL: verified replay, wrong tenant/merchant/amount/currency rejection, unique receipts, private RLS, and no legacy invoice mutation");
