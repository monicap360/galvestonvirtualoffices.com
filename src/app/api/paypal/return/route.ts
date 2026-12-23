import { createAdminClient } from "@/lib/supabase/admin";
import { getProfile } from "@/lib/session";
import { getTenant } from "@/lib/tenant";
import { createPayPalClient, verifyOrderSubject, providerId } from "@/lib/paypal-checkout";
import { attemptFields, boundedBody, configured, expectOrder, invoiceEligible, recordCapture, uuid, type Attempt } from "@/lib/paypal-server";

export const runtime="nodejs";
const page=(message:string,form="",status=200)=>new Response(
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>GVO PayPal sandbox</title></head><body><main><h1>PayPal sandbox</h1><p>'+message+'</p>'+form+'<p><a href="/contact">Return to Galveston Virtual Offices</a></p></main></body></html>',
  {status,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":"no-referrer",
    "Content-Security-Policy":"default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'","X-Content-Type-Options":"nosniff"}});
export async function GET(request:Request) {
  if(!configured(request)) return page("PayPal is not available on this site.","",503);
  const u=new URL(request.url), attempt=u.searchParams.get("attempt"), token=u.searchParams.get("token");
  // Provider browser redirects are not payment evidence; no writes occur on GET.
  if(!attempt) return page("An approval is not payment confirmation. The listing remains unpublished; this is a test only.");
  if(!uuid.test(attempt)||!providerId(token)) return page("The checkout reference was not recognized.","",400);
  const form='<form method="post" action="/api/paypal/return"><input name="attempt" type="hidden" value="'+attempt+
    '"><input name="order" type="hidden" value="'+token+'"><button type="submit">Complete test checkout</button></form>';
  return page("Approve the test payment below. No real money will be collected.",form);
}
export async function POST(request:Request) {
  const config=configured(request);
  if(!config) return page("PayPal is not available on this site.","",503);
  if(request.headers.get("origin")!==config.origin ||
    request.headers.get("content-type")?.split(";")[0]!=="application/x-www-form-urlencoded") return page("Invalid request.","",403);
  const body=await boundedBody(request,1024).catch(()=>null);
  if(body===null) return page("Invalid request.","",400);
  const p=new URLSearchParams(body), id=p.get("attempt"), orderId=p.get("order");
  if(!id||!uuid.test(id)||!providerId(orderId)) return page("The checkout reference was not recognized.","",400);
  try {
    const tenant=await getTenant();
    if(tenant?.slug!=="galveston") return page("Incorrect business.","",403);
    const db=createAdminClient(), result=await db.from("gvo_paypal_attempts").select(attemptFields).eq("id",id).eq("tenant_id",tenant.id)
      .eq("provider_order_id",orderId).maybeSingle();
    const a=result.data as Attempt|null;
    if(result.error) throw new Error("Checkout lookup failed");
    if(!a) return page("The checkout reference was not recognized.","",404);
    if(a.kind==="invoice") {
      const {profile}=await getProfile();
      if(!profile||profile.tenant_id!==tenant.id||profile.id!==a.owner_id||!a.invoice_id) return page("Sign in as the invoice owner.","",403);
      if(!a.provider_capture_id && (await invoiceEligible(db,a.invoice_id,profile.id,tenant.id))?.cents!==a.amount_cents)
        return page("This invoice is no longer eligible for online payment.","",409);
    }
    if(a.provider_capture_id) return page("This sandbox payment is already recorded. No real money was collected.");
    const pp=createPayPalClient(config), expected=expectOrder(a,config);
    let order=await pp.readOrder(orderId);
    if(!verifyOrderSubject(order,expected)) return page("Payment details did not match this request.","",409);
    if(order.status==="APPROVED") {
      // Capture only the exact order the buyer approved; stable provider idempotency even on timeouts.
      try { await pp.captureOrder(orderId,a.id); } catch { /* re-read authoritative status below */ }
      order=await pp.readOrder(orderId);
    }
    if(await recordCapture(db,a,config,order)) return page("Sandbox payment verified and recorded. No real money was collected.");
    return page("A completed test capture has not been confirmed. No receipt or fulfillment was issued.","",409);
  } catch {
    console.error("[paypal sandbox] capture unavailable");
    return page("Payment is not confirmed. Please retry later before starting another request.","",503);
  }
}
