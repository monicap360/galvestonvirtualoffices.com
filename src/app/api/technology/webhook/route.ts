import { stripeClient } from "@/lib/technology-payments";
import { recordTechnologyPayment } from "@/lib/technology-fulfillment";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const secret = process.env.GVO_STRIPE_WEBHOOK_SECRET;
  const signature = request.headers.get("stripe-signature");
  if (!secret || !signature) return new Response("Webhook unavailable", {status: 400});
  let event;
  try {
    event = stripeClient().webhooks.constructEvent(await request.text(), signature, secret);
  } catch {
    return new Response("Invalid webhook signature", {status: 400});
  }
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    if (event.data.object.payment_status === "paid") {
      try { await recordTechnologyPayment(event.data.object); }
      catch { console.error("[technology] payment reconciliation failed"); return new Response("Retry", {status: 503}); }
    }
  }
  return Response.json({received: true});
}
