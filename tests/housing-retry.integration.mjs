/* Run node tests/housing-retry.integration.mjs after npm run build.
 * Synthetic loopback DB; no production credentials or emails. */
import http from "node:http";
import {spawn} from "node:child_process";
import assert from "node:assert/strict";
const records=new Map();let outcome="normal",lookupMismatch=false,activeSlug="galveston",lookupCount=0;
const tenant={id:"11111111-1111-4111-8111-111111111111",slug:"galveston",name:"Synthetic tenant",support_email:"staff@example.invalid",mailing_address:null,brand_color:null};
const adminKey="synthetic-server-only-key";
const mock=http.createServer(async(req,res)=>{
  const u=new URL(req.url,"http://localhost");
  res.setHeader("Content-Type","application/json");
  if(u.pathname==="/rest/v1/tenants"){res.end(JSON.stringify({...tenant,slug:activeSlug}));return;}
  if(u.pathname==="/rest/v1/contact_messages"&&req.method==="POST"){
    let raw="";for await(const c of req)raw+=c;
    const row=JSON.parse(raw);
    if(outcome==="fail"){res.statusCode=500;res.end(JSON.stringify({message:"synthetic failure"}));return;}
    if(records.has(row.id)){res.statusCode=409;res.end(JSON.stringify({code:"23505",message:"synthetic existing primary key"}));return;}
    records.set(row.id,row);if(outcome==="uncertain"){res.statusCode=500;res.end(JSON.stringify({message:"synthetic uncertain response"}));return;}
    res.statusCode=201;res.end("");return;
  }
  if(u.pathname==="/rest/v1/contact_messages"&&req.method==="GET"){
    lookupCount++;
    assert.equal(req.headers.apikey,adminKey,"conflict lookup must use server-only client");
    assert.equal(u.searchParams.get("tenant_id"),"eq."+tenant.id);
    assert.equal(u.searchParams.get("select"),"id,tenant_id,name,email,phone,subject,message");
    const row=records.get(u.searchParams.get("id")?.slice(3));
    assert.ok(row,"expected exact primary-key lookup");
    res.end(JSON.stringify(lookupMismatch?{...row,email:"other@example.invalid"}:row));return;
  }
  res.statusCode=404;res.end(JSON.stringify({message:"synthetic mock only"}));
});
await new Promise(r=>mock.listen(0,"127.0.0.1",r));
const portProbe=http.createServer();await new Promise(r=>portProbe.listen(0,"127.0.0.1",r));const port=portProbe.address().port;await new Promise(r=>portProbe.close(r));
const origin="http://127.0.0.1:"+port;
const next=spawn(process.execPath,["node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p",String(port)],{
  env:{PATH:process.env.PATH,HOME:process.env.HOME,NEXT_TELEMETRY_DISABLED:"1",
    NEXT_PUBLIC_SUPABASE_URL:"http://127.0.0.1:"+mock.address().port,
    NEXT_PUBLIC_SUPABASE_ANON_KEY:"synthetic-public-key",SUPABASE_SERVICE_ROLE_KEY:adminKey,
    NEXT_PUBLIC_DEFAULT_TENANT:"galveston",RESEND_API_KEY:"",TZ:"UTC"},stdio:"inherit"
});
try{
  let ready=false;for(let i=0;i<50;i++){try{const r=await fetch(origin+"/robots.txt");if(r.ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,250));}assert.ok(ready,"local Next ready");
  const path="/housing/inquiry?residence=cruisers-getaway";
  async function rendered(path){
    const response=await fetch(origin+path);
    assert.equal(response.status,200);
    const html=await response.text();
    const action=html.match(/name="(\$ACTION_ID_[a-f0-9]+)"/)?.[1];
    const nonce=html.match(/name="requestNonce" value="([0-9a-f-]+)"/)?.[1];
    assert.ok(action,"rendered server action");assert.ok(nonce,"rendered request nonce");
    assert.ok(!html.includes(adminKey),"server-only key never rendered");
    return {action,nonce};
  }
  async function submit(path,fields,{action,nonce}){
    const form=new FormData();form.set(action,"");form.set("requestNonce",nonce);
    for(const [key,value] of Object.entries(fields))form.set(key,value);
    const r=await fetch(origin+path,{method:"POST",headers:{Origin:origin,Referer:origin+path},body:form,redirect:"manual"});
    assert.equal(r.status,303);return r.headers.get("location");
  }
  const date=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
  const values={residence:"cruisers-getaway",arrival:date(60),departure:date(95),guests:"2",pets:"none",name:"Synthetic guest",email:"guest@example.invalid"};
  const first=await rendered(path),second=await rendered(path);
  assert.notEqual(first.nonce,second.nonce,"fresh requests must render unique nonces");
  let loc=await submit(path,values,first);assert.match(loc,/sent=1/);assert.equal(records.size,1);
  loc=await submit(path,values,first);assert.match(loc,/sent=received/);assert.equal(records.size,1);assert.equal(lookupCount,1);
  const received=await (await fetch(origin+loc)).text();assert.match(received,/Your inquiry was already received/);assert.doesNotMatch(received,/confirmation email was unavailable/);
  console.log("PASS exact replay: one row; truthful already-received response");
  lookupMismatch=true;loc=await submit(path,values,first);assert.match(loc,/error=save/);assert.equal(records.size,1);assert.match(loc,new RegExp(first.nonce));lookupMismatch=false;
  console.log("PASS conflicting lookup rejected without success");
  loc=await submit(path,values,second);assert.match(loc,/sent=1/);assert.equal(records.size,2);
  loc=await submit(path,{...values,guests:"3"},first);assert.match(loc,/sent=1/);assert.equal(records.size,3);
  console.log("PASS two fresh nonces and changed content create distinct valid inquiries");
  const third=await rendered(path);outcome="uncertain";loc=await submit(path,values,third);assert.match(loc,/error=save/);assert.equal(records.size,4);assert.match(loc,new RegExp(third.nonce));assert.ok(!loc.includes("guest"));const retry=await rendered(loc);assert.equal(retry.nonce,third.nonce);outcome="normal";
  loc=await submit(path,values,retry);assert.match(loc,/sent=received/);assert.equal(records.size,4);
  console.log("PASS uncertain write retry retains nonce and verifies prior row");
  const fourth=await rendered(path);outcome="fail";loc=await submit(path,values,fourth);assert.match(loc,/error=save/);assert.equal(records.size,4);outcome="normal";
  const hostPath="/housing/hosts?product=directory",host=await rendered(hostPath);
  loc=await submit(hostPath,{propertyName:"Synthetic property",location:"Galveston TX",hostOption:"directory",units:"1",name:"Synthetic host",email:"host@example.invalid",authority:"yes"},host);
  assert.match(loc,/sent=1/);assert.equal(records.size,5);
  activeSlug="other";assert.equal((await fetch(origin+path)).status,404);
  loc=await submit(path,values,first);assert.match(loc,/error=save/);assert.equal(records.size,5);
  console.log("PASS failed save, distinct host route and non-Galveston tenant guard");
}finally{next.kill("SIGTERM");await new Promise(r=>mock.close(r));}
