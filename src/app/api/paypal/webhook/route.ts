import { createAdminClient } from "@/lib/supabase/admin";
import { createPayPalClient, object, providerId, verifyPaidSubscription,
  type PayPalConfig } from "@/lib/paypal-checkout";
import { attemptFields, boundedBody, configured, eventOrderId, fail, recordCapture, response, uuid,
  type Admin, type Attempt, type PayPalClient } from "@/lib/paypal-server";

export const runtime="nodejs";
const lifecycle:Record<string,{kind:"suspended"|"canceled";status:string}>={
  "BILLING.SUBSCRIPTION.SUSPENDED":{kind:"suspended",status:"SUSPENDED"},
  "BILLING.SUBSCRIPTION.CANCELLED":{kind:"canceled",status:"CANCELLED"},
  "BILLING.SUBSCRIPTION.EXPIRED":{kind:"canceled",status:"EXPIRED"},
};
async function recordSubscription(db:Admin, pp:PayPalClient, event:Record<string,unknown>) {
  const eventType=String(event.event_type), resource=object(event.resource);
  const paid=eventType==="PAYMENT.SALE.COMPLETED", lifecycleState=lifecycle[eventType];
  const subId=paid?resource.billing_agreement_id:resource.id;
  if(!providerId(subId)) return false;
  const {data:m,error}=await db.from("housing_memberships")
    .select("id,tenant_id,provider_plan_id,expected_amount_cents,currency")
    .eq("provider_subscription_id",subId).eq("provider_mode","sandbox").maybeSingle();
  if(error) throw new Error("Membership lookup failed");
  if(!m) return false; // not a membership created on this sandbox
  const {data:tenant,error:t}=await db.from("tenants").select("slug").eq("id",m.tenant_id).maybeSingle();
  if(t||tenant?.slug!=="galveston") throw new Error("Wrong membership tenant");
  const sub=await pp.readSubscription(subId);
  if(sub.id!==subId || sub.custom_id!==m.id || sub.plan_id!==m.provider_plan_id || m.currency!=="USD")
    throw new Error("Subscription binding mismatch");
  const created=typeof event.create_time==="string"?Date.parse(event.create_time):NaN;
  if(!Number.isFinite(created)||created>Date.now()+5*60_000) throw new Error("Invalid event date");
  let verified:ReturnType<typeof verifyPaidSubscription>=null;
  if(paid) {
    const at=typeof resource.create_time==="string"?Date.parse(resource.create_time):created;
    if(!Number.isFinite(at)) throw new Error("Invalid transaction date");
    const transactions=await pp.readSubscriptionTransactions(subId,at);
    verified=verifyPaidSubscription(sub,transactions,resource,{
      id:m.id,providerId:subId,planId:m.provider_plan_id,cents:m.expected_amount_cents,
    });
    if(!verified) throw new Error("Paid period not verified");
  } else if(!lifecycleState || sub.status!==lifecycleState.status) return false; // stale event, current status wins
  const log=await db.rpc("record_housing_membership_event",{
    p_tenant_id:m.tenant_id,p_membership_id:m.id,p_provider_event_id:event.id,
    p_provider_subscription_id:subId,p_provider_plan_id:m.provider_plan_id,p_provider_mode:"sandbox",
    p_event_kind:paid?"paid":lifecycleState.kind,p_provider_created_at:new Date(created).toISOString(),
    p_paid_through:verified?.paidThrough??null,p_paid_amount_cents:verified?.cents??null,p_currency:verified?.currency??null,
    p_provider_payment_id:verified?.paymentId??null,
  });
  if(log.error) throw new Error("Membership event not recorded");
  return true;
}
async function recordOrder(db:Admin, pp:PayPalClient, config:PayPalConfig, event:Record<string,unknown>) {
  const orderId=eventOrderId(event), captureId=object(event.resource).id;
  if(!orderId||!providerId(captureId)) return false;
  const {data,error}=await db.from("gvo_paypal_attempts").select(attemptFields).eq("provider_order_id",orderId).maybeSingle();
  const a=data as Attempt|null;
  if(error) throw new Error("Capture lookup failed");
  if(!a) return false;
  const {data:tenant,error:t}=await db.from("tenants").select("slug").eq("id",a.tenant_id).maybeSingle();
  if(t||tenant?.slug!=="galveston"||!uuid.test(a.id)) throw new Error("Wrong checkout tenant");
  if(!await recordCapture(db,a,config,await pp.readOrder(orderId),captureId)) throw new Error("Capture not verified");
  return true;
}
export async function POST(request:Request) {
  const config=configured(request);
  if(!config) return fail("Webhook unavailable.",503);
  if(request.headers.get("content-type")?.split(";")[0]?.trim()!=="application/json") return fail("Invalid content type.",415);
  const event=await boundedBody(request,128*1024).then(x=>object(JSON.parse(x))).catch(()=>({} as Record<string,unknown>));
  if(!providerId(event.id)||typeof event.event_type!=="string") return fail("Invalid event.",400);
  const pp=createPayPalClient(config);
  try {
    if(!await pp.verifyWebhook(request.headers,event)) return fail("Invalid event.",400);
    if(event.event_type==="PAYMENT.CAPTURE.COMPLETED") return response({received:true,matched:await recordOrder(createAdminClient(),pp,config,event)});
    if(event.event_type==="PAYMENT.SALE.COMPLETED"||Object.hasOwn(lifecycle,event.event_type))
      return response({received:true,matched:await recordSubscription(createAdminClient(),pp,event)});
    // Activation, refunds and disputes do not create a paid period. Refund/dispute
    // support requires separate verified balance reconciliation before production.
    return response({received:true,matched:false});
  } catch {
    console.error("[paypal sandbox] webhook reconciliation needs retry");
    return fail("Retry event later.",503);
  }
}
