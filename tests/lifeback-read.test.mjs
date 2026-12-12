import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { handleLifeBackRead, readGvoRows } from "../src/lib/lifeback-read.mjs";

const path = "/api/internal/lifeback";
const nowMs = 1796778600000;
const time = String(nowMs / 1000);
const secret = "synthetic-credential-life-back-gvo-only-94";
const pin = "01234567-abcd-1234-abcd-010203040506";
const outside = "01234567-abcd-1234-abcd-aabbccddeeff";
const signed = (view, timestamp = time, key = secret) =>
  createHmac("sha256",key).update(["GET",path,view,timestamp].join("\n")).digest("hex");
const req = ({ query = "?view=leads", timestamp = time, signature = signed("leads"), route = path, method = "GET" } = {}) =>
  new Request("https://example.invalid"+route+query,{method,headers:{"x-lifeback-timestamp":timestamp,"x-lifeback-signature":signature}});

test("signed named GET uses the pinned tenant and returns private no-store", async () => {
  const response = await handleLifeBackRead(req(),{secret,tenantId:pin,nowMs,read:async(v,t) => {
    assert.equal(v,"leads"); assert.equal(t,pin); return [];
  }});
  assert.equal(response.status,200);
  assert.match(response.headers.get("cache-control"),/private, no-store/);
  assert.deepEqual(await response.json(),{ok:true,business:"gvo",view:"leads",rows:[]});
});

test("bad method, path, view, timestamp or MAC never touches the source", async () => {
  const stale = String(Number(time)-61); const future = String(Number(time)+61);
  for (const input of [
    { query:"?view=leads&tenant="+outside },{query:"?view=leads&view=invoices"},{query:"?view=other"},
    { query:"?view=invoices" }, {method:"POST"}, {route:"/different"},
    { timestamp:stale,signature:signed("leads",stale) },{timestamp:future,signature:signed("leads",future)},
    { timestamp:time+"e0",signature:signed("leads",time+"e0") },
    { signature:signed("leads",time,"wrong") },{signature:signed("leads").toUpperCase()},{signature:""},
  ]) {
    let touched = false;
    const response = await handleLifeBackRead(req(input), {secret,tenantId:pin,nowMs,read:async()=>{touched=true;return [];}});
    assert.ok(response.status >= 400);
    assert.equal(touched,false);
  }
});

test("missing configuration fails closed and an upstream error is not an empty view", async () => {
  for (const config of [{secret:"",tenantId:pin},{secret,tenantId:"unverified"}]) {
    let touched=false;
    const response = await handleLifeBackRead(req(),{...config,nowMs,read:async()=>{touched=true;return []}});
    assert.equal(response.status,503); assert.equal(touched,false);
  }
  const error = await handleLifeBackRead(req(),{secret,tenantId:pin,nowMs,read:async()=>{throw Error("not-for-disclosure")}});
  assert.equal(error.status,503);
  assert.doesNotMatch(await error.text(),/not-for-disclosure|rows/);
});

const at = "2026-12-08T20:00:00.000Z", paidAt = "2026-12-08T21:00:00.000Z";
const company = {id:pin,slug:"galveston",active:true};
const lead = {id:"lead-a",tenant_id:pin,user_id:"user-a",plan_id:"plan-a",status:"pending",created_at:at};
const profile = {id:"user-a",tenant_id:pin,full_name:"Synthetic Customer",email:"not-for-export@example.invalid"};
const plan = {id:"plan-a",tenant_id:pin,name:"Mailbox Pro",price_cents:3900};
const invoice = {id:"invoice-a",tenant_id:pin,user_id:"user-a",reference:"GVO-TEST",description:"Office services",
  amount_cents:5900,currency:"usd",status:"awaiting_payment",payment_method:"check",created_at:at,paid_at:null};
const quote = {id:"quote-a",tenant_id:pin,user_id:"user-a",service_id:"service-a",quoted_price_cents:45990,status:"quoted",created_at:at};
const tables = {tenants:[company],mailbox_subscriptions:[lead],profiles:[profile],mailbox_plans:[plan],invoices:[invoice],
  service_orders:[quote],services:[{id:"service-a",tenant_id:pin,name:"Website build"}]};
function memoryDb(overrides={}) {
  const calls=[];
  return {calls,from(table){
    const ops=[];
    const add=(op,...args)=>{ops.push([op,...args]);return q;};
    const q = {select:v=>add("select",v),eq:(...args)=>add("eq",...args),not:(...args)=>add("not",...args),
      in:(...args)=>add("in",...args),order:(...args)=>add("order",...args),limit:v=>add("limit",v),
      maybeSingle:()=>add("maybeSingle"),
      then(resolve){
        calls.push({table,ops});
        const source=overrides[table] ?? tables[table] ?? [];
        if (source instanceof Error) return resolve({data:null,error:source});
        let rows=source.slice();
        for (const [op,key,arg,extra] of ops) {
          if(op==="eq") rows=rows.filter(r=>key.split(".").reduce((value,part)=>value?.[part],r)===arg);
          if(op==="in") rows=rows.filter(r=>arg.includes(r[key]));
          if(op==="not" && arg==="is" && extra===null) rows=rows.filter(r=>r[key]!=null);
          if(op==="limit") rows=rows.slice(0,key);
        }
        return resolve({data:ops.some(([o])=>o==="maybeSingle") ? rows[0]??null : rows,error:null});
      }};
    return q;
  }};
}

test("mailbox requests use subscription plan, scoped names and status without customer contacts", async () => {
  const db=memoryDb({mailbox_subscriptions:[lead,{...lead,id:"not-ours",tenant_id:outside},{...lead,id:"already-active",status:"active"}]});
  assert.deepEqual(await readGvoRows(db,"leads",pin),[{id:"lead-a",label:"Mailbox Pro",customer:"Synthetic Customer",status:"pending",at}]);
  assert.ok(db.calls.filter(c=>c.table!=="tenants").every(c=>c.ops.some(o=>o[0]==="eq" && o[1]==="tenant_id" && o[2]===pin)));
});

test("non-Galveston tenant cannot issue any business-data query", async () => {
  const db=memoryDb({tenants:[{...company,slug:"other"}]});
  await assert.rejects(()=>readGvoRows(db,"leads",pin));
  assert.deepEqual(db.calls.map(c=>c.table),["tenants"]);
});

test("payments require a paid row with paid date and remain distinct from invoice balances", async () => {
  const paid={...invoice,id:"paid",status:"paid",paid_at:paidAt};
  const db=memoryDb({invoices:[invoice,paid,{...invoice,id:"bad",status:"paid"},{...paid,id:"other",tenant_id:outside}]});
  const payments=await readGvoRows(db,"payments",pin);
  assert.deepEqual(payments,[{id:"paid",label:"GVO-TEST · Office services",customer:"Synthetic Customer",status:"paid",at:paidAt,amount:59,balance:0,paid:59,method:"check"}]);
  const invoices=await readGvoRows(db,"invoices",pin);
  assert.equal(invoices[0].status,"awaiting_payment"); assert.equal(invoices[0].balance,59);
  assert.equal(invoices[2].status,"paid"); assert.equal(invoices[2].paid,undefined);
});

test("quotes use only explicitly priced GVO service orders and never acquire payment semantics", async () => {
  const db=memoryDb({service_orders:[quote,{...quote,id:"unpriced",quoted_price_cents:null},{...quote,id:"other",tenant_id:outside}]});
  const rows=await readGvoRows(db,"quotes",pin);
  assert.deepEqual(rows,[{id:"quote-a",label:"Website build",customer:"Synthetic Customer",status:"quoted",at,amount:459.9}]);
});

test("all views are bounded to 25 rows", async () => {
  const db=memoryDb({mailbox_subscriptions:Array.from({length:27},(_,i)=>({...lead,id:"lead-"+i}))});
  const rows=await readGvoRows(db,"leads",pin);
  assert.equal(rows.length,25);
});


const born = "2026-12-10T15:10:00.000Z";
const later = "2026-12-10T16:20:00.000Z";
const intake = {id:"shared-native-id",tenant_id:pin,name:"Synthetic Visitor",subject:"Mailbox pricing",handled:false,created_at:born,
 email:"private@example.invalid",phone:"000000000",message:"Never export raw intake"};
const service = {id:"svc-web",tenant_id:pin,name:"Small website build",category:"web_platform"};
const inquiry = {id:"shared-native-id",tenant_id:pin,user_id:"user-a",service_id:service.id,status:"inquiry",created_at:later,
 config:{notes:"Never export quote intake config"},services:service};

test("mobile leads use native contact and quote-first ingress alongside canonical mailbox rows",async()=>{
 const db=memoryDb({
  mailbox_subscriptions:[{...lead,id:"shared-native-id"}],
  contact_messages:[intake,{...intake,id:"reviewed",subject:null,handled:true,created_at:at},{...intake,id:"outside-contact",tenant_id:outside}],
  service_orders:[inquiry,{...inquiry,id:"outside-order",tenant_id:outside},
   {...inquiry,id:"outside-service",services:{...service,tenant_id:outside}},
   {...inquiry,id:"wrong-service",services:{...service,id:"not-the-order-service"}},
   {...inquiry,id:"not-quote-first",services:{...service,category:"marketing_assistant"}},
   {...inquiry,id:"already-quoted",status:"quoted"}],
 });
 const rows=await readGvoRows(db,"leads",pin);
 assert.deepEqual(rows,[
  {id:"service-inquiry-shared-native-id",label:"Website/platform inquiry · Small website build",customer:"Synthetic Customer",status:"inquiry",at:later},
  {id:"contact-shared-native-id",label:"Website message · Mailbox pricing",customer:"Synthetic Visitor",status:"new",at:born},
  {id:"contact-reviewed",label:"Website message",customer:"Synthetic Visitor",status:"handled",at},
  {id:"shared-native-id",label:"Mailbox Pro",customer:"Synthetic Customer",status:"pending",at},
 ]);
 assert.ok(db.calls.filter(c=>c.table!=="tenants").every(c=>c.ops.some(o=>o[0]==="eq" && o[1]==="tenant_id" && o[2]===pin)));
 const contacts=db.calls.find(call=>call.table==="contact_messages").ops.find(op=>op[0]==="select")[1];
 assert.doesNotMatch(contacts,/\b(email|phone|message)\b/);
 const orderQuery=db.calls.find(call=>call.table==="service_orders").ops;
 assert.ok(orderQuery.some(op=>op[0]==="eq"&&op[1]==="services.tenant_id"&&op[2]===pin));
 assert.ok(orderQuery.some(op=>op[0]==="eq"&&op[1]==="services.category"&&op[2]==="web_platform"));
});

test("missing contact tenant schema looks unavailable rather than a verified empty list",async()=>{
 const db=memoryDb({contact_messages:new Error("internal missing tenant key")});
 const response=await handleLifeBackRead(req(),{secret,tenantId:pin,nowMs,read:(view,id)=>readGvoRows(db,view,id)});
 assert.equal(response.status,503);
 assert.equal("rows" in (await response.json()),false);
});

test("newest merged feed is bounded and duplicate source IDs are emitted once",async()=>{
 const contacts=Array.from({length:25},(_,i)=>({...intake,id:"contact-fixture-"+i}));
 const orders=Array.from({length:25},(_,i)=>({...inquiry,id:"quote-fixture-"+i}));
 const bounded=await readGvoRows(memoryDb({contact_messages:contacts,service_orders:orders}),"leads",pin);
 assert.equal(bounded.length,25);
 assert.ok(bounded.every(r=>r.id.startsWith("service-inquiry-")));
 const duplicates=await readGvoRows(memoryDb({contact_messages:[intake,intake],service_orders:[inquiry,inquiry]}),"leads",pin);
 assert.equal(duplicates.length,3);
 assert.equal(new Set(duplicates.map(row=>row.id)).size,3);
});

