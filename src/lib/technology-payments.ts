import Stripe from "stripe";
import { z } from "zod";

export const checkoutInput = z.object({
  id: z.uuid(),
  slug: z.string().max(100),
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().max(254).pipe(z.email()),
  phone: z.string().trim().max(40),
  delivery: z.enum(["remote", "in_person"]),
  notes: z.string().trim().max(2000),
  consent: z.literal(true),
  website: z.literal("").optional(),
}).strict();

export function checkoutPublishableKey(env = process.env) {
  if (env.GVO_TECH_CHECKOUT_ENABLED !== "true") return null;
  const key = env.GVO_STRIPE_PUBLISHABLE_KEY;
  const secret = env.GVO_STRIPE_SECRET_KEY;
  const mode = env.GVO_STRIPE_MODE;
  if (mode !== "test" && mode !== "live") return null;
  if (!key?.startsWith(`pk_${mode}_`) || !secret?.startsWith(`sk_${mode}_`) ||
      !env.GVO_STRIPE_WEBHOOK_SECRET?.startsWith("whsec_") || !env.SUPABASE_SERVICE_ROLE_KEY) return null;
  return key;
}
export function allowedTechnologyOrigin(origin: string | null, env = process.env) {
  if (!origin) return false;
  if (env.GVO_STRIPE_MODE === "live") return origin === technologyOrigin || origin === "https://www.galvestonvirtualoffices.com";
  if (env.GVO_STRIPE_MODE !== "test" || !env.GVO_TECH_TEST_ORIGIN) return false;
  return origin === env.GVO_TECH_TEST_ORIGIN && origin !== technologyOrigin && origin !== "https://www.galvestonvirtualoffices.com";
}
export function stripeClient() {
  const key = process.env.GVO_STRIPE_SECRET_KEY;
  if (!key) throw new Error("Stripe not configured");
  return new Stripe(key, { maxNetworkRetries: 2, timeout: 12000 });
}
export const technologyOrigin = "https://galvestonvirtualoffices.com";

export type PaymentOrder = {
  id: string; tenant_id: string; offer_slug: string; offer_title: string; amount_cents: number;
  customer_name: string; customer_email: string; customer_phone: string | null; delivery: string; notes: string;
  payment_status: string; stripe_session_id: string | null; stripe_mode: string;
};

export function verifiedPayment(session: Stripe.Checkout.Session, order: PaymentOrder, mode: string | undefined) {
  return (mode === "test" || mode === "live") && order.stripe_mode === mode && session.mode === "payment" && session.status === "complete" && session.payment_status === "paid" &&
    session.id === order.stripe_session_id && session.client_reference_id === order.id &&
    session.metadata?.purpose === "gvo_technology" && session.metadata?.tenant_id === order.tenant_id &&
    session.metadata?.offer_slug === order.offer_slug && session.amount_total === order.amount_cents &&
    session.currency === "usd" && session.livemode === (mode === "live") &&
    typeof session.payment_intent === "string" && session.payment_intent.length > 0;
}
