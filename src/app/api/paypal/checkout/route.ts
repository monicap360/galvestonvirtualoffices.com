import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getTenant } from "@/lib/tenant";
import { getProfile } from "@/lib/session";
import { findTechnologyOffer } from "@/lib/technology-catalog";
import { checkoutInput } from "@/lib/technology-payments";
import { createPayPalClient, paypalApprovalUrl, providerId, verifyOrderSubject, verifySubscriptionPlan, type PayPalConfig } from "@/lib/paypal-checkout";
import { attemptFields, boundedBody, configured, fail, invoiceEligible, response, type Admin, type Attempt } from "@/lib/paypal-server";

export const runtime="nodejs";
const inputSchema=z.discriminatedUnion("kind",[
  z.object({kind:z.literal("technology"),order:checkoutInput}).strict(),
  z.object({kind:z.literal("invoice"),id:z.uuid()}).strict(),
  z.object({kind:z.literal("housing_membership"),id:z.uuid()}).strict(),
]);

async function startMembership(db:Admin, config:PayPalConfig, tenantId:string, ownerId:string, id:string) {
  const {data:m,error}=await db.from("housing_memberships")
    .select("id,provider_mode,provider_subscription_id,provider_plan_id,expected_amount_cents,currency,state,billing_interval")
    .eq("id",id).eq("tenant_id",tenantId).eq("owner_id",ownerId).maybeSingle();
  if(error) throw new Error("Membership lookup failed");
  if(!m || m.provider_mode!=="sandbox" || m.state!=="pending" || m.currency!=="USD" ||
     !providerId(m.provider_plan_id) || !Number.isSafeInteger(m.expected_amount_cents) || m.expected_amount_cents<=0) return fail("Membership is not eligible for checkout.",409);
  const monthly=process.env.GVO_PAYPAL_SANDBOX_MONTHLY_PLAN_ID, yearly=process.env.GVO_PAYPAL_SANDBOX_ANNUAL_PLAN_ID;
  const interval=m.provider_plan_id===monthly&&monthly!==yearly?"month":m.provider_plan_id===yearly&&monthly!==yearly?"year":null;
  if(!interval || m.billing_interval!==interval) return fail("The membership plan is not configured.",503);
  const client=createPayPalClient(config);
  if(!verifySubscriptionPlan(await client.readPlan(m.provider_plan_id),{id:m.provider_plan_id,cents:m.expected_amount_cents,interval}))
    return fail("The membership plan terms could not be verified.",503);
  const sub=providerId(m.provider_subscription_id)?await client.readSubscription(m.provider_subscription_id):await client.createSubscription({id:m.id,planId:m.provider_plan_id});
  if(!providerId(sub.id)||sub.status!=="APPROVAL_PENDING"||
    (m.provider_subscription_id!==null && (sub.id!==m.provider_subscription_id || sub.custom_id!==m.id || sub.plan_id!==m.provider_plan_id)))
    return fail("This subscription is no longer awaiting approval.",409);
  const approvalUrl=paypalApprovalUrl(sub);
  if(!approvalUrl) return fail("PayPal approval is unavailable.",503);
  if(!m.provider_subscription_id) {
    const saved=await db.from("housing_memberships").update({provider_subscription_id:sub.id})
      .eq("id",m.id).eq("tenant_id",tenantId).eq("owner_id",ownerId).eq("state","pending").eq("provider_mode","sandbox")
      .is("provider_subscription_id",null).select("id").maybeSingle();
    if(saved.error) throw new Error("Membership binding failed");
    if(!saved.data) {
      const prior=await db.from("housing_memberships").select("provider_subscription_id").eq("id",m.id)
        .eq("tenant_id",tenantId).eq("owner_id",ownerId).eq("state","pending").eq("provider_mode","sandbox").maybeSingle();
      if(prior.error||prior.data?.provider_subscription_id!==sub.id) return fail("Existing checkout differs. Please retry.",409);
    }
  }
  return response({approvalUrl});
}
export async function POST(request:Request) {
  const config=configured(request);
  if(!config) return fail("PayPal checkout is not available here.",503);
  if(request.headers.get("origin")!==config.origin) return fail("Invalid request.",403);
  if(request.headers.get("content-type")?.split(";")[0]?.trim()!=="application/json") return fail("Invalid content type.",415);
  const input=inputSchema.safeParse(await boundedBody(request,8192).then(JSON.parse).catch(()=>null));
  if(!input.success) return fail("Check your checkout details.");
  try {
    const tenant=await getTenant();
    if(tenant?.slug!=="galveston") return fail("Incorrect business.",403);
    const db=createAdminClient();
    const data=input.data;
    let row:Attempt;
    if(data.kind==="technology") {
      const offer=findTechnologyOffer(data.order.slug);
      if(!offer||offer.purchase!=="fixed"||!offer.dollars||!Number.isSafeInteger(offer.dollars*100)) return fail("This service requires an approved quote.",409);
      const existingStripe=await db.from("technology_orders").select("id").eq("id",data.order.id).eq("tenant_id",tenant.id).maybeSingle();
      if(existingStripe.error) throw new Error("Existing checkout lookup failed");
      if(existingStripe.data) return fail("An existing checkout already uses this reference.",409);
      const snapshot={slug:offer.slug,title:offer.title,name:data.order.name,email:data.order.email,phone:data.order.phone,
        delivery:data.order.delivery,notes:data.order.notes,consent:data.order.consent};
      const inserted=await db.from("gvo_paypal_attempts").upsert({
        id:data.order.id,tenant_id:tenant.id,kind:"technology",amount_cents:offer.dollars*100,merchant_id:config.merchantId,order_snapshot:snapshot,
      },{onConflict:"id",ignoreDuplicates:true});
      if(inserted.error) throw new Error("Checkout record failed");
      const prior=await db.from("gvo_paypal_attempts").select(attemptFields).eq("id",data.order.id).eq("tenant_id",tenant.id).maybeSingle();
      row=prior.data as Attempt;
      if(prior.error||!row||row.kind!=="technology"||row.amount_cents!==offer.dollars*100||
        !row.order_snapshot||!Object.entries(snapshot).every(([key,value])=>(row.order_snapshot as Record<string,unknown>)[key]===value))
        return fail("Existing checkout differs. Start a new request.",409);
    } else {
      const {profile}=await getProfile();
      if(!profile||profile.tenant_id!==tenant.id) return fail("Sign in to the correct business.",403);
      if(data.kind==="housing_membership") return await startMembership(db,config,tenant.id,profile.id,data.id);
      const approved=await invoiceEligible(db,data.id,profile.id,tenant.id);
      if(!approved) return fail("This invoice is not approved for online payment.",409);
      const inserted=await db.from("gvo_paypal_attempts").upsert({
        id:randomUUID(),tenant_id:tenant.id,owner_id:profile.id,invoice_id:data.id,kind:"invoice",amount_cents:approved.cents,merchant_id:config.merchantId,
      },{onConflict:"invoice_id",ignoreDuplicates:true});
      if(inserted.error) throw new Error("Invoice checkout record failed");
      const prior=await db.from("gvo_paypal_attempts").select(attemptFields).eq("invoice_id",data.id)
        .eq("tenant_id",tenant.id).eq("owner_id",profile.id).maybeSingle();
      row=prior.data as Attempt;
      if(prior.error||!row||row.kind!=="invoice"||row.amount_cents!==approved.cents) return fail("Invoice changed after checkout.",409);
    }
    if(row.merchant_id!==config.merchantId||row.provider_capture_id) return fail("Checkout is no longer payable.",409);
    const pp=createPayPalClient(config);
    const order=row.provider_order_id?await pp.readOrder(row.provider_order_id):await pp.createOrder({id:row.id,cents:row.amount_cents});
    if(!providerId(order.id)|| (row.provider_order_id && order.id!==row.provider_order_id) ||
      !["CREATED","PAYER_ACTION_REQUIRED","SAVED"].includes(String(order.status))) return fail("This checkout is no longer available.",409);
    if(row.provider_order_id && !verifyOrderSubject(order,{id:row.id,providerId:row.provider_order_id,cents:row.amount_cents,merchantId:row.merchant_id}))
      return fail("PayPal order did not match this request.",409);
    const approvalUrl=paypalApprovalUrl(order);
    if(!approvalUrl) return fail("PayPal approval is unavailable.",503);
    if(!row.provider_order_id) {
      const saved=await db.from("gvo_paypal_attempts").update({provider_order_id:order.id})
        .eq("id",row.id).eq("tenant_id",tenant.id).is("provider_order_id",null).select("id").maybeSingle();
      if(saved.error) throw new Error("Payment order binding failed");
      if(!saved.data) {
        const latest=await db.from("gvo_paypal_attempts").select("provider_order_id").eq("id",row.id).eq("tenant_id",tenant.id).maybeSingle();
        if(latest.error||latest.data?.provider_order_id!==order.id) return fail("Existing checkout differs. Please retry.",409);
      }
    }
    return response({approvalUrl});
  } catch {
    // Never log processor responses, credentials or checkout form contents.
    console.error("[paypal sandbox] checkout unavailable");
    return fail("Checkout could not be started. No payment was confirmed.",503);
  }
}
