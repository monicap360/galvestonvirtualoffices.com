import test from "node:test";
import assert from "node:assert/strict";
import {
  paypalCheckoutConfig, paypalCheckoutAvailable, decimalUsd, verifyCapturedOrder,
  verifyPaidSubscription, paypalApprovalUrl, createPayPalClient,
} from "../src/lib/paypal-checkout.ts";

const base = {
  GVO_PAYPAL_SANDBOX_ENABLED: "true", GVO_PAYPAL_SANDBOX_ORIGIN: "https://gvo-staging.example.com",
  GVO_PAYPAL_SANDBOX_CLIENT_ID: "sandbox-client", GVO_PAYPAL_SANDBOX_CLIENT_SECRET: "sandbox-secret",
  GVO_PAYPAL_SANDBOX_MERCHANT_ID: "SBOXMERCHANT", GVO_PAYPAL_SANDBOX_WEBHOOK_ID: "SBOXWEBHOOK",
  GVO_PAYPAL_SANDBOX_SUPABASE_URL: "https://sandboxdb.supabase.co", NEXT_PUBLIC_SUPABASE_URL: "https://sandboxdb.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "server-role",
};
const subject = { id: "43811c49-c281-4a1f-89cd-60c0a44d8094", providerId: "ORDER1", cents: 19900, merchantId: "SBOXMERCHANT" };
const order = () => ({id:"ORDER1",status:"COMPLETED",intent:"CAPTURE",purchase_units:[{
  reference_id: subject.id, custom_id: subject.id, payee:{merchant_id:subject.merchantId},
  amount:{value:"199.00",currency_code:"USD"}, payments:{captures:[{id:"CAPTURE1",status:"COMPLETED",final_capture:true,amount:{value:"199.00",currency_code:"USD"}}]},
}]});
const membership = {...subject,providerId:"I-EXAMPLE",planId:"P-PLAN1",cents:1900};
const event = {id:"SALE1",amount:{total:"19.00",currency:"USD"},billing_agreement_id:"I-EXAMPLE"};
const subscription = () => ({
  id:"I-EXAMPLE",plan_id:"P-PLAN1",status:"ACTIVE",custom_id:subject.id,
  billing_info:{last_payment:{amount:{value:"19.00",currency_code:"USD"},time:"2026-12-21T10:00:00Z"},next_billing_time:"2027-01-21T10:00:00Z"},
});
const transaction = () => ({id:"SALE1",status:"COMPLETED",time:"2026-12-21T10:00:00Z",amount_with_breakdown:{gross_amount:{value:"19.00",currency_code:"USD"}}});

test("sandbox gate fails closed for missing credentials, mismatched database, production host and insecure origin", () => {
  assert.equal(paypalCheckoutConfig({}),null);
  for (const override of [{GVO_PAYPAL_SANDBOX_WEBHOOK_ID:""},{GVO_PAYPAL_SANDBOX_SUPABASE_URL:"https://other.supabase.co"},{GVO_PAYPAL_SANDBOX_ORIGIN:"https://www.galvestonvirtualoffices.com"},{GVO_PAYPAL_SANDBOX_ORIGIN:"http://gvo-staging.example.com"},{GVO_PAYPAL_SANDBOX_ORIGIN:"https://gvo-staging.example.com/x"}]) assert.equal(paypalCheckoutConfig({...base,...override}),null);
  assert.ok(paypalCheckoutConfig(base));
  assert.equal(paypalCheckoutAvailable("galvestonvirtualoffices.com",base),false);
  assert.equal(paypalCheckoutAvailable("gvo-staging.example.com",base),true);
});
test("USD decimal parsing rejects floats, noncanonical money and wrong currencies", () => {
  assert.equal(decimalUsd({value:"199.00",currency_code:"USD"}),19900);
  for(const amount of [{value:199,currency_code:"USD"},{value:"199.001",currency_code:"USD"},{value:"199.00",currency_code:"CAD"},{value:"1e3",currency_code:"USD"}]) assert.equal(decimalUsd(amount),null);
});
test("only the fully captured, exact amount and merchant attested order counts", () => {
  assert.deepEqual(verifyCapturedOrder(order(),subject),{captureId:"CAPTURE1",cents:19900,currency:"USD"});
  for (const mutate of [
    x=>x.id="OTHER",x=>x.status="APPROVED",x=>x.purchase_units[0].reference_id="OTHER",
    x=>x.purchase_units[0].payee.merchant_id="OTHER",x=>x.purchase_units[0].payments.captures[0].status="PENDING",
    x=>x.purchase_units[0].payments.captures[0].amount.value="1.00",
    x=>x.purchase_units[0].payments.captures[0].final_capture=false,
    x=>x.purchase_units[0].payments.captures.push({...x.purchase_units[0].payments.captures[0],id:"CAPTURE2"}),
  ]) {const x=order();mutate(x);assert.equal(verifyCapturedOrder(x,subject),null);}
});
test("subscription activation is not evidence; match event sale, transaction, plan, subject and paid-through", () => {
  const now=Date.parse("2026-12-21T12:00:00Z");
  assert.deepEqual(verifyPaidSubscription(subscription(),[transaction()],event,membership,now),{paymentId:"SALE1",cents:1900,currency:"USD",paidThrough:"2027-01-21T10:00:00.000Z"});
  assert.equal(verifyPaidSubscription(subscription(),[],event,membership,now),null);
  assert.equal(verifyPaidSubscription({...subscription(),custom_id:"someone-else"},[transaction()],event,membership,now),null);
  const wrong=transaction();wrong.amount_with_breakdown.gross_amount.value="10.00";
  assert.equal(verifyPaidSubscription(subscription(),[wrong],event,membership,now),null);
  assert.equal(verifyPaidSubscription(subscription(),[transaction()],{...event,billing_agreement_id:"I-OTHER"},membership,now),null);
  assert.equal(verifyPaidSubscription(subscription(),[transaction()],event,membership,Date.parse("2027-02-01")),null);
});
test("approval redirect permits only the exact PayPal sandbox host over HTTPS", () => {
  assert.equal(paypalApprovalUrl({links:[{rel:"approve",href:"https://www.sandbox.paypal.com/checkoutnow?token=ORDER1"}]}),"https://www.sandbox.paypal.com/checkoutnow?token=ORDER1");
  for (const href of ["http://www.sandbox.paypal.com/checkoutnow","https://sandbox.paypal.com.evil.test/x","https://www.paypal.com/checkoutnow","https://x@www.sandbox.paypal.com/checkoutnow","https://www.sandbox.paypal.com:8080/checkoutnow"]) assert.equal(paypalApprovalUrl({links:[{rel:"approve",href}]}),null);
});
test("order creation uses provider idempotency and server-only amount / approved callback origin", async () => {
  const calls=[];
  const client=createPayPalClient(paypalCheckoutConfig(base),async (url,init)=>{
    calls.push({url,init});
    return Response.json(calls.length===1?{access_token:"test-token"}:{id:"ORDER1",links:[{rel:"approve",href:"https://www.sandbox.paypal.com/checkoutnow?token=ORDER1"}]});
  });
  const result=await client.createOrder({id:subject.id,cents:subject.cents});
  assert.equal(result.id,"ORDER1");
  assert.equal(calls[1].url,"https://api-m.sandbox.paypal.com/v2/checkout/orders");
  assert.equal(new Headers(calls[1].init.headers).get("PayPal-Request-Id"),subject.id);
  const sent=JSON.parse(calls[1].init.body);
  assert.equal(sent.purchase_units[0].amount.value,"199.00");
  assert.equal(sent.purchase_units[0].payee.merchant_id,subject.merchantId);
  assert.match(sent.payment_source.paypal.experience_context.return_url,/^https:\/\/gvo-staging\.example\.com\/api\/paypal\/return\?/);
});
test("webhook authenticity verdict comes from PayPal, not the request", async () => {
  let status="FAILURE", n=0;
  const client=createPayPalClient(paypalCheckoutConfig(base),async()=>Response.json(++n===1?{access_token:"test-token"}:{verification_status:status}));
  const h=new Headers(Object.fromEntries(["auth-algo","cert-url","transmission-id","transmission-sig","transmission-time"].map(x=>["paypal-"+x,"test"])));
  assert.equal(await client.verifyWebhook(h,{id:"WH-EVENT"}),false);
  status="SUCCESS";
  assert.equal(await client.verifyWebhook(h,{id:"WH-EVENT"}),true);
  assert.equal(await client.verifyWebhook(new Headers(),{id:"WH-EVENT"}),false);
});
