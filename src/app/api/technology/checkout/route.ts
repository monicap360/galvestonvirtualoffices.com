import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getTenant } from "@/lib/tenant";
import { findTechnologyOffer } from "@/lib/technology-catalog";
import { checkoutInput, checkoutPublishableKey, allowedTechnologyOrigin, stripeClient, technologyOrigin, type PaymentOrder } from "@/lib/technology-payments";

export const runtime = "nodejs";
const error = (message: string, status = 400) => Response.json({ error: message }, { status });

export async function POST(request: NextRequest) {
  if (!checkoutPublishableKey()) return error("Online checkout is not available. Please contact us to arrange your service.", 503);
  // Prevent cross-site requests and keep this merchant confined to GVO.
  const origin = request.headers.get("origin");
  if (!allowedTechnologyOrigin(origin)) return error("Invalid request.", 403);
  if (!request.headers.get("content-type")?.includes("application/json")) return error("Invalid request.", 415);
  const body = await request.json().catch(() => null);
  const parsed = checkoutInput.safeParse(body);
  if (!parsed.success) return error("Check your contact details and service selection.");
  const input = parsed.data;
  const offer = findTechnologyOffer(input.slug);
  if (!offer || offer.purchase !== "fixed" || !offer.dollars) return error("This service requires a custom quote.");
  try {
    const tenant = await getTenant();
    if (tenant?.slug !== "galveston") return error("Online checkout is not available for this business.", 403);
    const db = createAdminClient();
    const amount = offer.dollars * 100;
    const row = {
      id: input.id, tenant_id: tenant.id, offer_slug: offer.slug, offer_title: offer.title, amount_cents: amount,
      stripe_mode: process.env.GVO_STRIPE_MODE!,
      customer_name: input.name, customer_email: input.email, customer_phone: input.phone || null,
      delivery: input.delivery, notes: input.notes,
    };
    // The guest-generated high-entropy ID is the per-attempt idempotency key.
    // Persist before creating a payment session; do not overwrite an existing order.
    const inserted = await db.from("technology_orders").upsert(row, { onConflict: "id", ignoreDuplicates: true });
    if (inserted.error) return error("We couldn't save your order. No checkout was started. Please retry.", 503);
    const {data, error: lookupError} = await db.from("technology_orders").select("*").eq("id", input.id).eq("tenant_id", tenant.id).single();
    const order = data as PaymentOrder | null;
    if (lookupError || !order || Object.entries(row).some(([key, value]) => order[key as keyof PaymentOrder] !== value)) {
      return error("Your order details changed. Reload to start a new order.", 409);
    }
    if (order.payment_status !== "pending") return error("This order is no longer payable. Contact us if you need help.", 409);
    const stripe = stripeClient();
    const returnOrigin = process.env.GVO_STRIPE_MODE === "test" ? process.env.GVO_TECH_TEST_ORIGIN! : technologyOrigin;
    const session = order.stripe_session_id
      ? await stripe.checkout.sessions.retrieve(order.stripe_session_id)
      : await stripe.checkout.sessions.create({
          mode: "payment",
          ui_mode: "embedded_page",
          allowed_payment_method_types: ["card"],
          customer_email: input.email,
          client_reference_id: row.id,
          metadata: {purpose: "gvo_technology", tenant_id: tenant.id, offer_slug: offer.slug},
          line_items: [{quantity: 1, price_data: {currency: "usd", unit_amount: amount, product_data: {name: offer.title + (offer.interval === "month" ? " (one month; no automatic renewal)" : "")}}}],
          return_url: `${returnOrigin}/services/technology/confirmation?session_id={CHECKOUT_SESSION_ID}`,
          redirect_on_completion: "always",
          adaptive_pricing: {enabled: false},
        }, { idempotencyKey: `gvo-tech-${row.id}` });
    if (!session.client_secret || session.status !== "open") return error("This checkout has ended. Please contact us or start a new order.", 409);
    const saved = await db.from("technology_orders").update({stripe_session_id: session.id}).eq("id", row.id).eq("tenant_id", tenant.id).eq("payment_status", "pending").select("id").single();
    if (saved.error || !saved.data) return error("We couldn't link your payment session. Please retry this order.", 503);
    return Response.json({clientSecret: session.client_secret}, {headers: {"Cache-Control": "no-store"}});
  } catch {
    console.error("[technology checkout] unavailable");
    return error("Checkout could not be started. Please retry; no payment is confirmed.", 503);
  }
}
