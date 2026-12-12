import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendTransactionalEmail } from "@/lib/email";
import { verifiedPayment, type PaymentOrder } from "@/lib/technology-payments";

// Fulfillment is called from signed Stripe events (and may be safely replayed).
export async function recordTechnologyPayment(session: Stripe.Checkout.Session) {
  if (session.metadata?.purpose !== "gvo_technology") return "ignored";
  if (!session.client_reference_id) throw new Error("Missing order reference");
  const db = createAdminClient();
  const {data, error} = await db.from("technology_orders").select("*").eq("id", session.client_reference_id).maybeSingle();
  if (error || !data) throw new Error("Technology order unavailable");
  const order = data as PaymentOrder;
  if (!verifiedPayment(session, order, process.env.GVO_STRIPE_MODE)) throw new Error("Payment verification failed");
  const {data: tenant, error: tenantError} = await db.from("tenants").select("slug, support_email").eq("id", order.tenant_id).single();
  if (tenantError || tenant?.slug !== "galveston") throw new Error("Incorrect merchant tenant");
  // Conditional update handles duplicated or concurrent event deliveries.
  const {data: updated, error: updateError} = await db.from("technology_orders")
    .update({payment_status: "paid", fulfillment_status: "needs_scheduling", stripe_payment_intent: session.payment_intent, paid_at: new Date().toISOString()})
    .eq("id", order.id).eq("tenant_id", order.tenant_id).eq("payment_status", "pending").select("id").maybeSingle();
  if (updateError) throw new Error("Payment recording failed");
  if (!updated) return "already-recorded";
  const amount = (order.amount_cents / 100).toFixed(2);
  const [receipt, staff] = await Promise.allSettled([
    sendTransactionalEmail({to: order.customer_email, subject: "Galveston Virtual Offices — technology service payment received",
      text: `Your payment of $${amount} for ${order.offer_title} was received. Order reference: ${order.id}. We will contact you to arrange your appointment. Please do not send passwords or API keys by email.`}),
    tenant.support_email ? sendTransactionalEmail({to: tenant.support_email, subject: "New paid technology service order", text: `A paid order needs scheduling. Reference: ${order.id}. Open Admin → Technology Orders to review.`}) : Promise.resolve(false),
  ]);
  const delivery = await db.from("technology_orders").update({
    receipt_accepted: receipt.status === "fulfilled" && receipt.value,
    staff_notice_accepted: staff.status === "fulfilled" && staff.value,
  }).eq("id", order.id).eq("tenant_id", order.tenant_id);
  if (delivery.error) console.warn("[technology] email delivery status not saved");
  if (receipt.status !== "fulfilled" || !receipt.value || staff.status !== "fulfilled" || !staff.value) console.warn("[technology] payment saved; email delivery unavailable");
  return "recorded";
}
