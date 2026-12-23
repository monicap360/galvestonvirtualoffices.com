import { createAdminClient } from "@/lib/supabase/admin";
import { createPayPalClient, object, paypalCheckoutAvailable, paypalCheckoutConfig, providerId,
  verifyCapturedOrder, type PayPalConfig } from "@/lib/paypal-checkout";
export const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export const attemptFields = "id,tenant_id,owner_id,invoice_id,kind,amount_cents,merchant_id,order_snapshot,provider_order_id,provider_capture_id";
export type Attempt = {
  id:string; tenant_id:string; owner_id:string|null; invoice_id:string|null; kind:"technology"|"invoice";
  amount_cents:number; merchant_id:string; order_snapshot:unknown; provider_order_id:string|null; provider_capture_id:string|null;
};
export const configured = (request: Request) => paypalCheckoutAvailable(request.headers.get("host")) ? paypalCheckoutConfig() : null;
export const response = (body: object, status=200) => Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
export const fail = (message: string, status=400) => response({error:message},status);
export type Admin = ReturnType<typeof createAdminClient>;
export type PayPalClient = ReturnType<typeof createPayPalClient>;
export async function boundedBody(request: Request, max: number): Promise<string> {
  const advertised = request.headers.get("content-length");
  if (advertised !== null && (!/^\d+$/.test(advertised) || Number(advertised)>max)) throw new Error("Body too large");
  const reader=request.body?.getReader(), decoder=new TextDecoder("utf-8",{fatal:true});
  if (!reader) return "";
  let length=0, body="";
  try {
    for (;;) {
      const piece=await reader.read();
      if (piece.done) break;
      length+=piece.value.byteLength;
      if (length>max) { await reader.cancel(); throw new Error("Body too large"); }
      body+=decoder.decode(piece.value,{stream:true});
    }
    return body+decoder.decode();
  } finally { reader.releaseLock(); }
}
export async function invoiceEligible(db:Admin, invoiceId:string, ownerId:string, tenantId:string) {
  if (process.env.GVO_PAYPAL_SANDBOX_INVOICES_ENABLED !== "true") return null;
  const [{data:approval,error:a},{data:invoice,error:i}]=await Promise.all([
    db.from("gvo_paypal_invoice_approvals").select("amount_cents,approved_until,revoked_at")
      .eq("invoice_id",invoiceId).eq("tenant_id",tenantId).eq("owner_id",ownerId).maybeSingle(),
    db.from("invoices").select("amount_cents,currency,status")
      .eq("id",invoiceId).eq("tenant_id",tenantId).eq("user_id",ownerId).maybeSingle(),
  ]);
  if (a||i) throw new Error("Invoice lookup failed");
  if (!approval||!invoice||approval.revoked_at!==null||!(Date.parse(approval.approved_until)>Date.now())||
      invoice.status!=="awaiting_payment"||invoice.currency?.toUpperCase()!=="USD"||
      !Number.isSafeInteger(invoice.amount_cents)||invoice.amount_cents<=0||approval.amount_cents!==invoice.amount_cents) return null;
  return {cents: invoice.amount_cents as number};
}
export function expectOrder(a:Attempt, config:PayPalConfig) {
  if (!providerId(a.provider_order_id) || a.merchant_id!==config.merchantId) throw new Error("Wrong provider checkout");
  return {id:a.id, providerId:a.provider_order_id, cents:a.amount_cents, merchantId:a.merchant_id};
}
export async function recordCapture(db:Admin, a:Attempt, config:PayPalConfig, order:unknown, captureEventId?:string) {
  const expected=expectOrder(a,config), verified=verifyCapturedOrder(order,expected);
  if (!verified || (captureEventId && verified.captureId!==captureEventId)) return false;
  const receipt=await db.rpc("record_gvo_paypal_sandbox_capture",{
    p_attempt_id:a.id, p_tenant_id:a.tenant_id, p_provider_order_id:expected.providerId,
    p_provider_capture_id:verified.captureId, p_merchant_id:expected.merchantId,
    p_paid_amount_cents:verified.cents,p_currency:verified.currency,
  });
  if(receipt.error) throw new Error("Unable to record PayPal evidence");
  return receipt.data===true;
}
export function eventOrderId(event:unknown) {
  const resource=object(object(event).resource);
  const id=object(object(resource.supplementary_data).related_ids).order_id;
  return providerId(id) ? id : null;
}
