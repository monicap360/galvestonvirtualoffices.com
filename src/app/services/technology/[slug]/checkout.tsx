"use client";
import { useEffect, useRef, useState } from "react";
import { loadStripe, type StripeEmbeddedCheckout } from "@stripe/stripe-js";

type PaymentProvider = "stripe" | "paypal";

export default function Checkout({
  slug, publishableKey, paypalAvailable,
}: {slug: string; publishableKey: string | null; paypalAvailable: boolean}) {
  const form = useRef<HTMLFormElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const checkout = useRef<StripeEmbeddedCheckout | null>(null);
  const attempts = useRef<Partial<Record<PaymentProvider, string>>>({});
  const inFlight = useRef(false);
  const [busy, setBusy] = useState<PaymentProvider | null>(null);
  const [started, setStarted] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    function restoreAfterBack(event: PageTransitionEvent) {
      if (!event.persisted) return;
      inFlight.current = false;
      setBusy(null);
    }
    window.addEventListener("pageshow", restoreAfterBack);
    return () => window.removeEventListener("pageshow", restoreAfterBack);
  }, []);
  async function start(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (inFlight.current || started || !form.current) return;
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const provider = submitter?.getAttribute("value") ?? (publishableKey ? "stripe" : "paypal");
    if ((provider !== "stripe" && provider !== "paypal") ||
        (provider === "stripe" && !publishableKey) ||
        (provider === "paypal" && !paypalAvailable)) return;

    const data = new FormData(form.current);
    inFlight.current = true;
    setBusy(provider); setMessage("");
    let leavingForPayPal = false;
    try {
      const order = {
        id: attempts.current[provider] ??= crypto.randomUUID(), slug,
        name: data.get("name"), email: data.get("email"), phone: data.get("phone"),
        delivery: data.get("delivery"), notes: data.get("notes"),
        consent: data.get("consent") === "on", website: data.get("website"),
      };
      const response = await fetch(provider === "paypal" ? "/api/paypal/checkout" : "/api/technology/checkout", {
        method: "POST", headers: {"Content-Type":"application/json"},
        body: JSON.stringify(provider === "paypal" ? {kind: "technology", order} : order),
      });
      const result = await response.json();
      if (!response.ok) {
        setMessage(typeof result?.error === "string" ? result.error : "Checkout is currently unavailable.");
        return;
      }

      if (provider === "paypal") {
        if (typeof result?.approvalUrl !== "string") throw new Error("Checkout unavailable");
        const target = new URL(result.approvalUrl);
        if (target.origin !== "https://www.sandbox.paypal.com" ||
            target.username || target.password ||
            !["/checkoutnow", "/checkoutnow/"].includes(target.pathname) ||
            !target.searchParams.get("token")) throw new Error("Checkout unavailable");
        window.location.assign(target.href);
        leavingForPayPal = true;
        return;
      }

      if (!publishableKey || typeof result?.clientSecret !== "string" || !result.clientSecret) {
        setMessage(typeof result?.error === "string" ? result.error : "Checkout is currently unavailable.");
        return;
      }
      const stripe = await loadStripe(publishableKey);
      if (!stripe || !container.current) throw new Error("Checkout unavailable");
      checkout.current?.destroy();
      checkout.current = await stripe.createEmbeddedCheckoutPage({clientSecret: result.clientSecret});
      checkout.current?.mount(container.current);
      setStarted(true);
    } catch { setMessage("We couldn't load the secure checkout. Please retry this order or contact us."); }
    finally {
      if (!leavingForPayPal) {
        inFlight.current = false;
        setBusy(null);
      }
    }
  }
  return <div className="card p-6">
    <form ref={form} onSubmit={start} onChange={() => { if (!inFlight.current) attempts.current = {}; }} hidden={started} className="space-y-4">
      <h2 className="text-xl font-bold text-white">Your details</h2>
      <p className="text-sm text-slate-400">No account required. {paypalAvailable && !publishableKey ? "Sandbox orders are not charged or scheduled." : "We will contact you to schedule your service after a verified live payment."}</p>
      <input name="website" hidden tabIndex={-1} autoComplete="off"/>
      <label className="block">Full name <span className="text-red-400">*</span><input className="input mt-1" name="name" required maxLength={120} autoComplete="name"/></label>
      <label className="block">Email <span className="text-red-400">*</span><input className="input mt-1" name="email" type="email" required maxLength={254} autoComplete="email"/></label>
      <label className="block">Phone (optional)<input className="input mt-1" name="phone" type="tel" maxLength={40} autoComplete="tel"/></label>
      <label className="block">Service preference <span className="text-red-400">*</span><select className="input mt-1" name="delivery" required><option value="remote">Remote appointment</option><option value="in_person">In-person appointment in Galveston</option></select></label>
      <label className="block">What would you like help with? (optional)<textarea className="input mt-1" name="notes" rows={3} maxLength={2000} placeholder="Do not enter passwords, API keys or payment details."/></label>
      <label className="flex items-start gap-2 text-sm text-slate-300"><input type="checkbox" required name="consent" className="mt-1"/> <span>I understand this payment is for the described service. Third-party fees are separate, and an appointment will be scheduled with me. No automatic renewal.</span></label>
      {publishableKey && <button type="submit" value="stripe" disabled={busy !== null} className="btn-primary w-full">{busy === "stripe" ? "Loading secure checkout…" : "Continue to secure card checkout"}</button>}
      {paypalAvailable && <button type="submit" value="paypal" disabled={busy !== null} className={publishableKey ? "btn-outline w-full justify-center" : "btn-primary w-full"}>{busy === "paypal" ? "Opening PayPal sandbox…" : "Continue to PayPal sandbox"}</button>}
    </form>
    {started && <p className="mb-3 text-sm text-slate-300">Enter your card details securely through Stripe. Your appointment is not scheduled until confirmed by our team.</p>}
    <div ref={container}/>
    {message && <p role="alert" className="mt-4 text-red-300">{message}</p>}
  </div>;
}
