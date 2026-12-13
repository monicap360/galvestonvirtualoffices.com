import test from "node:test";
import assert from "node:assert/strict";
import { technologyGroups, technologyOffers, findTechnologyOffer, technologyPrice } from "../src/lib/technology-catalog.ts";
import { checkoutInput, checkoutPublishableKey, allowedTechnologyOrigin, verifiedPayment } from "../src/lib/technology-payments.ts";

const base = {GVO_TECH_CHECKOUT_ENABLED:"true",GVO_STRIPE_MODE:"test",GVO_STRIPE_PUBLISHABLE_KEY:"pk_test_example",GVO_STRIPE_SECRET_KEY:"sk_test_example",GVO_STRIPE_WEBHOOK_SECRET:"whsec_example",SUPABASE_SERVICE_ROLE_KEY:"configured",GVO_TECH_TEST_ORIGIN:"https://staging.example.test"};
const id = "01234567-89ab-4cde-8f12-34567890abcd";
const order = {id,tenant_id:"gvo-tenant",offer_slug:"chatgpt-dot",offer_title:"ChatGPT Dot setup & personalization",amount_cents:14900, stripe_mode:"test",stripe_session_id:"cs_test_example",payment_status:"pending"};
const session = {id:"cs_test_example",mode:"payment",status:"complete",payment_status:"paid",client_reference_id:id,metadata:{purpose:"gvo_technology",tenant_id:"gvo-tenant",offer_slug:"chatgpt-dot"},amount_total:14900,currency:"usd",livemode:false,payment_intent:"pi_example"};

test("all offers are unique and well-formed, with direct purchase limited to fixed scope", () => {
  assert.equal(new Set(technologyOffers.map(o=>o.slug)).size, technologyOffers.length);
  assert.equal(technologyGroups.length,10);
  assert.equal(technologyOffers.length,93);
  for (const o of technologyOffers) {
    assert.match(o.slug,/^[a-z0-9-]+$/);
    assert.ok(o.description);
    assert.ok(o.dollars === null || Number.isInteger(o.dollars) && o.dollars > 0);
    if (o.purchase === "fixed") assert.ok(o.dollars);
    if (o.purchase === "quote" && o.dollars !== null) assert.match(technologyPrice(o),/^From /);
  }
  assert.equal(findTechnologyOffer("chatgpt-dot").dollars,149);
  assert.equal(findTechnologyOffer("openclaw").purchase,"quote");
  assert.equal(technologyPrice(findTechnologyOffer("tech-essentials")),"$49/month");
});
test("checkout refuses tampered amounts, invalid details and missing consent", () => {
  const body = {id,slug:"chatgpt-dot",name:"Synthetic Customer",email:"synthetic@example.test",phone:"",delivery:"remote",notes:"",consent:true,website:""};
  assert.ok(checkoutInput.safeParse(body).success);
  for (const patch of [{amount:1},{email:"invalid"},{consent:false},{website:"bot"},{id:"bad"},{delivery:"unknown"}]) {
    assert.ok(!checkoutInput.safeParse({...body,...patch}).success);
  }
});
test("checkout is disabled by default and mixed test/live credentials are rejected", () => {
  assert.equal(checkoutPublishableKey({}),null);
  assert.equal(checkoutPublishableKey(base),base.GVO_STRIPE_PUBLISHABLE_KEY);
  for (const patch of [{GVO_TECH_CHECKOUT_ENABLED:"false"},{GVO_STRIPE_SECRET_KEY:"sk_live_example"},{GVO_STRIPE_WEBHOOK_SECRET:""},{SUPABASE_SERVICE_ROLE_KEY:""},{GVO_STRIPE_MODE:"unset"}]) assert.equal(checkoutPublishableKey({...base,...patch}),null);
  assert.ok(allowedTechnologyOrigin(base.GVO_TECH_TEST_ORIGIN,base));
  assert.ok(!allowedTechnologyOrigin("https://galvestonvirtualoffices.com",base));
  assert.ok(!allowedTechnologyOrigin("https://wrong.example",base));
  assert.ok(allowedTechnologyOrigin("https://galvestonvirtualoffices.com",{...base,GVO_STRIPE_MODE:"live"}));
});
test("payment status must be fully verified against server order", () => {
  assert.equal(verifiedPayment(session,order,"test"),true);
  for (const patch of [{amount_total:1},{currency:"eur"},{id:"cs_test_other"},{payment_status:"unpaid"},{status:"open"},{livemode:true},{client_reference_id:"other"},{payment_intent:null},{metadata:{...session.metadata,tenant_id:"wrong"}},{metadata:{...session.metadata,offer_slug:"wrong"}}]) {
    assert.equal(verifiedPayment({...session,...patch},order,"test"),false);
  }
  assert.equal(verifiedPayment(session, {...order,stripe_mode:"live"}, "test"), false);
  assert.equal(verifiedPayment(session, order, undefined), false);
});

test("Stripe rejects forged or altered webhook bodies", async () => {
  const {default: Stripe} = await import("stripe");
  const stripe = new Stripe("sk_test_synthetic");
  const payload = JSON.stringify({id:"evt_synthetic",type:"checkout.session.completed",data:{object:session}});
  const secret = "whsec_synthetic";
  const header = stripe.webhooks.generateTestHeaderString({payload,secret});
  assert.equal(stripe.webhooks.constructEvent(payload,header,secret).type,"checkout.session.completed");
  assert.throws(()=>stripe.webhooks.constructEvent(payload+" ",header,secret));
  assert.throws(()=>stripe.webhooks.constructEvent(payload,header,"whsec_wrong"));
});
