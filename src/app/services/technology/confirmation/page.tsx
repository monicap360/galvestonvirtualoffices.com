import Link from "next/link";
import { stripeClient } from "@/lib/technology-payments";
import { createAdminClient } from "@/lib/supabase/admin";
export const metadata = {title: "Technology service payment", robots: {index: false, follow: false}};

export default async function Confirmation({searchParams}: {searchParams: Promise<{session_id?: string}>}) {
  const {session_id} = await searchParams;
  let paid = false;
  let reference = "";
  if (typeof session_id === "string" && /^cs_(test|live)_[a-zA-Z0-9]+$/.test(session_id)) {
    try {
      const session = await stripeClient().checkout.sessions.retrieve(session_id);
      if (session.metadata?.purpose === "gvo_technology" && session.payment_status === "paid") {
        const {data} = await createAdminClient().from("technology_orders").select("id,payment_status").eq("stripe_session_id", session_id).maybeSingle();
        paid = data?.payment_status === "paid";
        reference = paid && data ? data.id : "";
      }
    } catch { console.warn("[technology] confirmation unavailable"); }
  }
  return <div className="mx-auto max-w-2xl px-4 py-16">
    <section className="card p-8">
      <h1 className="text-3xl font-bold text-white">{paid ? "Payment received" : "Payment not yet verified"}</h1>
      <p className="mt-4 text-slate-300">{paid ? "Thank you! Our team will contact you to schedule your technology service." : "If you completed payment, wait for confirmation or contact us with your Stripe receipt. Do not pay again until your order is checked."}</p>
      {paid && <p className="mt-4 break-all text-sm text-slate-400">Order reference: {reference}</p>}
      <div className="mt-6 flex flex-wrap gap-3"><Link href="/services/technology" className="btn-outline">Browse services</Link><Link href="/contact" className="btn-primary">Contact us</Link></div>
    </section>
  </div>;
}
