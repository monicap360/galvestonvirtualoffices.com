import assert from "node:assert/strict";
import test from "node:test";
import { processContact } from "../src/lib/contact-intake.ts";
import * as housing from "../src/lib/housing-intake.ts";

const nonce="95f83911-cc98-4317-96f3-dbf3fdd1c11d";
const tenant="11111111-1111-4111-8111-111111111111";
const otherTenant="22222222-2222-4222-8222-222222222222";
const values={name:"Synthetic guest",email:"guest@example.invalid",phone:"",subject:"Stay request",message:"30 nights"};
function form(){const f=new FormData();for(const [k,v] of Object.entries(values))f.set(k,v);return f;}

test("verified replay does not send another customer or office notice",async()=>{
  let sends=0;
  assert.equal(await processContact(form(),"staff@example.invalid",async()=>({error:null,alreadySaved:true}),async()=>{sends++;return true}),"already-saved");
  assert.equal(sends,0);
});

test("form nonce is validated and ID is tenant and exact-payload scoped",()=>{
  assert.equal(typeof housing.housingRequestNonce,"function");
  assert.equal(housing.housingRequestNonce(nonce),nonce);
  assert.equal(housing.housingRequestNonce(nonce.toUpperCase()),nonce);
  for(const bad of [null,nonce+"x","00000000-0000-0000-0000-000000000000", "not-a-uuid"])assert.equal(housing.housingRequestNonce(bad),undefined);
  const id=housing.housingContactId(tenant,nonce,values);
  assert.match(id,/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(housing.housingContactId(tenant,nonce,values),id);
  assert.notEqual(housing.housingContactId(otherTenant,nonce,values),id);
  assert.notEqual(housing.housingContactId(tenant,nonce,{...values,message:"31 nights"}),id);
  assert.notEqual(housing.housingContactId(tenant,"05c6f949-2eb6-4e90-8bce-ebddfc1cee25",values),id);
});

test("only an exact verified conflict can be marked already saved",async()=>{
  assert.equal(typeof housing.saveHousingContact,"function");
  let saved;
  const duplicate={code:"23505"};
  const insert=async row=>{saved=row;return {error:duplicate}};
  const exact=async(id,tenantId)=>{assert.equal(id,saved.id);assert.equal(tenantId,tenant);return saved};
  assert.deepEqual(await housing.saveHousingContact(tenant,nonce,values,insert,exact),{error:null,alreadySaved:true});
  for(const lookup of [async()=>null,async()=>({...saved,tenant_id:otherTenant}),async()=>({...saved,email:"different@example.invalid"}),async()=>{throw Error("unavailable")}]) {
    const result=await housing.saveHousingContact(tenant,nonce,values,insert,lookup);
    assert.ok(result.error);
    assert.notEqual(result.alreadySaved,true);
  }
  assert.deepEqual(await housing.saveHousingContact(tenant,nonce,values,async()=>({error:null}),assert.fail),{error:null});
  assert.ok((await housing.saveHousingContact(tenant,nonce,values,async()=>({error:{code:"42501"}}),assert.fail)).error);
});
