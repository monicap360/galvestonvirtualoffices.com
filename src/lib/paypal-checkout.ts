// Server-side only: never serialize this object to client components.
type Env = Record<string, string | undefined>;
const apiBase = "https://api-m.sandbox.paypal.com";
export type PayPalConfig = {
  origin: string; clientId: string; secret: string; webhookId: string; merchantId: string;
};
export function paypalCheckoutConfig(env: Env = process.env): PayPalConfig | null {
  if (env.GVO_PAYPAL_SANDBOX_ENABLED !== "true") return null;
  const origin = env.GVO_PAYPAL_SANDBOX_ORIGIN;
  const clientId = env.GVO_PAYPAL_SANDBOX_CLIENT_ID;
  const secret = env.GVO_PAYPAL_SANDBOX_CLIENT_SECRET;
  const webhookId = env.GVO_PAYPAL_SANDBOX_WEBHOOK_ID;
  const merchantId = env.GVO_PAYPAL_SANDBOX_MERCHANT_ID;
  if (!origin || !clientId || !secret || !providerId(webhookId) || !providerId(merchantId) ||
    !env.SUPABASE_SERVICE_ROLE_KEY || !env.GVO_PAYPAL_SANDBOX_SUPABASE_URL ||
    env.NEXT_PUBLIC_SUPABASE_URL !== env.GVO_PAYPAL_SANDBOX_SUPABASE_URL) return null;
  try {
    const url = new URL(origin);
    if (url.origin !== origin || url.protocol !== "https:" || url.port || url.username || url.password ||
      url.hostname === "galvestonvirtualoffices.com" || url.hostname.endsWith(".galvestonvirtualoffices.com")) return null;
  } catch { return null; }
  return {origin, clientId, secret, webhookId, merchantId};
}
export function paypalCheckoutAvailable(host: string | null, env: Env = process.env) {
  const config = paypalCheckoutConfig(env);
  return !!config && host === new URL(config.origin).host;
}
export function providerId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(value);
}
export function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function array(value: unknown): unknown[] { return Array.isArray(value) ? value : []; }
export function decimalUsd(amount: unknown): number | null {
  const {value, currency_code} = object(amount);
  if (currency_code !== "USD" || typeof value !== "string" || !/^(0|[1-9]\d{0,7})(\.\d{1,2})?$/.test(value)) return null;
  const [dollars, cents = ""] = value.split(".");
  const result = Number(dollars) * 100 + Number(cents.padEnd(2, "0"));
  return Number.isSafeInteger(result) && result > 0 ? result : null;
}
export function paypalApprovalUrl(resource: unknown): string | null {
  for (const link of array(object(resource).links)) {
    const {rel, href} = object(link);
    if ((rel !== "approve" && rel !== "payer-action") || typeof href !== "string") continue;
    try {
      const url = new URL(href);
      if (url.origin === "https://www.sandbox.paypal.com" && !url.username && !url.password) return url.href;
    } catch { /* malformed link */ }
  }
  return null;
}
type ExpectedOrder = { id: string; providerId: string; cents: number; merchantId: string };
export function verifyOrderSubject(resource: unknown, expected: ExpectedOrder): boolean {
  const order = object(resource), units = array(order.purchase_units);
  if (order.id !== expected.providerId || order.intent !== "CAPTURE" || units.length !== 1) return false;
  const unit = object(units[0]);
  return unit.reference_id === expected.id && unit.custom_id === expected.id &&
    object(unit.payee).merchant_id === expected.merchantId && decimalUsd(unit.amount) === expected.cents;
}
export function verifyCapturedOrder(resource: unknown, expected: ExpectedOrder) {
  const order = object(resource);
  if (order.status !== "COMPLETED" || !verifyOrderSubject(order, expected)) return null;
  const unit = object(array(order.purchase_units)[0]);
  const captures = array(object(unit.payments).captures);
  if (captures.length !== 1) return null;
  const capture = object(captures[0]);
  if (!providerId(capture.id) || capture.status !== "COMPLETED" || capture.final_capture !== true ||
    decimalUsd(capture.amount) !== expected.cents) return null;
  return {captureId: capture.id, cents: expected.cents, currency: "USD" as const};
}
type ExpectedSubscription = { id: string; providerId: string; planId: string; cents: number };
function timestamp(value: unknown): number { return typeof value === "string" ? Date.parse(value) : NaN; }
export function verifyPaidSubscription(resource: unknown, transactions: unknown, sale: unknown, expected: ExpectedSubscription, now = Date.now()) {
  const sub = object(resource), event = object(sale), amount = object(event.amount);
  if (sub.id !== expected.providerId || sub.plan_id !== expected.planId || sub.custom_id !== expected.id ||
    sub.status !== "ACTIVE" || event.billing_agreement_id !== expected.providerId || !providerId(event.id) ||
    decimalUsd({value: amount.total, currency_code: amount.currency}) !== expected.cents) return null;
  const tx = array(transactions).map(object).find(x => x.id === event.id);
  const info = object(sub.billing_info), last = object(info.last_payment);
  const lastAt = timestamp(last.time), nextAt = timestamp(info.next_billing_time), paidAt = timestamp(tx?.time);
  // A delayed or out-of-order sale cannot unlock a later paid period.
  if (!tx || tx.status !== "COMPLETED" ||
    decimalUsd(object(tx.amount_with_breakdown).gross_amount) !== expected.cents || decimalUsd(last.amount) !== expected.cents ||
    !Number.isFinite(paidAt) || !Number.isFinite(lastAt) || Math.abs(paidAt - lastAt) > 5 * 60_000 ||
    !Number.isFinite(nextAt) || nextAt <= now || nextAt <= paidAt) return null;
  return {paymentId:event.id,cents:expected.cents,currency:"USD" as const,paidThrough:new Date(nextAt).toISOString()};
}
export function verifySubscriptionPlan(resource: unknown, expected: {id:string; cents:number; interval:"month"|"year"}) {
  const plan = object(resource), cycles = array(plan.billing_cycles);
  if (plan.id !== expected.id || plan.status !== "ACTIVE" || cycles.length !== 1) return false;
  const cycle = object(cycles[0]), frequency = object(cycle.frequency), preferences = object(plan.payment_preferences);
  // Require a transparent indefinite recurring plan with no trial, setup fee or taxes.
  const setup = object(preferences.setup_fee);
  const taxes = object(plan.taxes);
  return cycle.tenure_type === "REGULAR" && cycle.total_cycles === 0 &&
    frequency.interval_unit === expected.interval.toUpperCase() && frequency.interval_count === 1 &&
    decimalUsd(object(cycle.pricing_scheme).fixed_price) === expected.cents &&
    (setup.value === undefined || /^(?:0|0\.0{1,2})$/.test(String(setup.value))) &&
    (taxes.percentage === undefined || /^(?:0|0\.0{1,2})$/.test(String(taxes.percentage)));
}
export function createPayPalClient(config: PayPalConfig, request: typeof fetch = fetch) {
  let token: string | undefined;
  async function json(path: string, method: string = "GET", payload?: unknown, requestId?: string) {
    if (!token) {
      const response = await request(apiBase + "/v1/oauth2/token", {
        method:"POST", headers:{Authorization:"Basic "+Buffer.from(config.clientId+":"+config.secret).toString("base64"),
          "Content-Type":"application/x-www-form-urlencoded"},
        body:"grant_type=client_credentials",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12_000),
      });
      const {access_token} = object(await response.json());
      if (!response.ok || typeof access_token !== "string" || !access_token) throw new Error("PayPal authentication unavailable");
      token = access_token;
    }
    const headers = new Headers({Authorization:"Bearer "+token,"Content-Type":"application/json"});
    if (requestId) headers.set("PayPal-Request-Id",requestId);
    if (method === "POST") headers.set("Prefer","return=representation");
    const response = await request(apiBase + path,{method,headers,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12_000),
      ...(payload !== undefined ? {body:JSON.stringify(payload)} : {})});
    if (!response.ok) throw new Error("PayPal request failed");
    return object(await response.json());
  }
  const idPath = (id: string) => {
    if (!providerId(id)) throw new Error("Invalid PayPal reference");
    return encodeURIComponent(id);
  };
  return {
    async createOrder(order: {id: string; cents: number}) {
      if (!Number.isSafeInteger(order.cents) || order.cents <= 0 || order.cents > 2_000_000_000) throw new Error("Invalid order amount");
      return json("/v2/checkout/orders","POST",{
        intent:"CAPTURE",
        purchase_units:[{reference_id:order.id,custom_id:order.id,payee:{merchant_id:config.merchantId},
          amount:{currency_code:"USD",value:(order.cents/100).toFixed(2)}}],
        payment_source:{paypal:{experience_context:{
          payment_method_preference:"IMMEDIATE_PAYMENT_REQUIRED",user_action:"PAY_NOW",
          return_url:config.origin+"/api/paypal/return?attempt="+encodeURIComponent(order.id),
          cancel_url:config.origin+"/contact",
        }}},
      },order.id);
    },
    readOrder(id: string) {return json("/v2/checkout/orders/"+idPath(id));},
    captureOrder(id: string, attemptId: string) {
      return json("/v2/checkout/orders/"+idPath(id)+"/capture","POST",{},"capture-"+attemptId);
    },
    readPlan(id: string) { return json("/v1/billing/plans/"+idPath(id)); },
    createSubscription(membership: {id: string; planId: string}) {
      return json("/v1/billing/subscriptions","POST",{plan_id:membership.planId,custom_id:membership.id,
        application_context:{shipping_preference:"NO_SHIPPING",user_action:"SUBSCRIBE_NOW",
          return_url:config.origin+"/api/paypal/return?membership="+encodeURIComponent(membership.id),
          cancel_url:config.origin+"/contact"}},membership.id);
    },
    readSubscription(id: string) { return json("/v1/billing/subscriptions/"+idPath(id)); },
    async readSubscriptionTransactions(id: string, at: number) {
      const time = new Date(at);
      const start = new Date(time.getTime()-24*60*60_000), end = new Date(Math.min(Date.now(),time.getTime()+24*60*60_000));
      if (!Number.isFinite(time.getTime()) || end <= start) throw new Error("Unusable payment date");
      const query = new URLSearchParams({start_time:start.toISOString(),end_time:end.toISOString()});
      return array((await json("/v1/billing/subscriptions/"+idPath(id)+"/transactions?"+query)).transactions);
    },
    async verifyWebhook(headers: Headers, webhookEvent: unknown) {
      const fields = ["auth_algo","cert_url","transmission_id","transmission_sig","transmission_time"];
      const verification: Record<string, unknown> = {webhook_id:config.webhookId,webhook_event:webhookEvent};
      for (const field of fields) {
        const value = headers.get("paypal-"+field.replaceAll("_","-"));
        if (!value || value.length > 2048) return false;
        verification[field] = value;
      }
      return (await json("/v1/notifications/verify-webhook-signature","POST",verification)).verification_status === "SUCCESS";
    },
  };
}
