import { publicPageMetadata } from "@/lib/public-page-metadata";
import Link from "next/link";
import { getMailboxPlans } from "@/lib/catalog";
import { subscribeMailbox } from "@/app/orders/actions";
import { money } from "@/lib/format";
import { pricingInquiryHref } from "@/lib/pricing-inquiry";

export const metadata = publicPageMetadata("/mailboxes", "Virtual Mailboxes & Business Addresses in Galveston, TX",
  "Get a Galveston street address for business mail and packages. Compare virtual mailbox plans, local pickup, and available scanning and forwarding.",
);

export default async function MailboxesPage({ searchParams }: PageProps<"/mailboxes">) {
  const [plans, { plan, error }] = await Promise.all([getMailboxPlans(), searchParams]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-14">
      <header className="max-w-2xl">
        <h1 className="text-3xl font-bold text-white">A Galveston mailing address with local pickup</h1>
        <p className="mt-3 text-slate-400">
          Get a Galveston street address for letters and packages. Check your dashboard when mail arrives,
          then pick it up locally or ask about scanning and forwarding for your plan.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="#mailbox-plans" className="btn-primary">Compare mailbox plans</Link>
          <Link href={pricingInquiryHref("mailbox")} className="btn-outline">Request pricing</Link>
        </div>
      </header>

      <section className="mt-10" aria-labelledby="mailbox-steps">
        <h2 id="mailbox-steps" className="text-2xl font-bold text-white">How to get your mailbox</h2>
        <ol className="mt-4 grid gap-3 text-sm text-slate-300 sm:grid-cols-3">
          <li className="card p-4"><strong className="block text-white">Choose a plan</strong>Compare included mail handling and optional services below.</li>
          <li className="card p-4"><strong className="block text-white">Complete USPS Form 1583</strong>We provide the mailbox onboarding instructions before mail service starts.</li>
          <li className="card p-4"><strong className="block text-white">Arrange pickup or forwarding</strong>Choose local pickup or check what remote handling your plan includes.</li>
        </ol>
      </section>

      <h2 id="mailbox-plans" className="mt-12 scroll-mt-6 text-2xl font-bold text-white">Choose your plan</h2>
      <p className="mt-2 text-sm text-slate-400">After you submit, we’ll provide an invoice for your first month or year, with business-check payment instructions.</p>
      {typeof error === "string" && <p role="alert" className="mt-3 text-sm text-amber-300">{error === "failed" ? "We couldn’t save your subscription. Please try again or contact us." : "That plan couldn’t be selected. Please choose an available plan below."}</p>}
      {plans.length === 0 ? (
        <p className="mt-6 rounded-lg bg-amber-400/10 text-amber-300 border border-amber-400/20 px-4 py-3">
          Mailbox plans are temporarily unavailable. Request pricing and our team can help.
        </p>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          {plans.map((p) => (
            <div id={`plan-${p.id}`} key={p.id} className={`card flex scroll-mt-6 flex-col p-6 ${p.id === plan ? "ring-1 ring-violet-400/50" : ""}`}>
              <h3 className="text-lg font-semibold text-white">{p.name}</h3>
              <p className="mt-1 text-sm text-slate-400">{p.description}</p>
              <div className="mt-4 text-3xl font-bold text-white">
                {money(p.price_cents)}<span className="text-base font-normal text-slate-400">/{p.interval}</span>
              </div>
              <ul className="mt-5 flex-1 space-y-2 text-sm text-slate-300">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2"><span className="text-violet-300">✓</span>{f}</li>
                ))}
              </ul>
              <form action={subscribeMailbox} className="mt-6">
                <input type="hidden" name="plan_id" value={p.id} />
                <button className={p.id === plan ? "btn-primary w-full" : "btn-outline w-full"}>{p.id === plan ? "Continue with this plan" : "Get this plan"}</button>
              </form>
              <Link href={pricingInquiryHref("mailbox", p.id)} className="mt-3 text-center text-sm font-semibold text-violet-300 underline">
                Request pricing for {p.name}
              </Link>
            </div>
          ))}
        </div>
      )}

      <div className="card mt-14 flex flex-col items-center gap-4 border-violet-400/20 p-10 text-center">
        <h2 className="text-2xl font-bold text-white">Questions about your mail setup?</h2>
        <p className="max-w-xl text-slate-300">Talk to a local team member — we&apos;ll help you pick the right plan and walk you through Form 1583.</p>
        <Link href={pricingInquiryHref("mailbox")} className="btn-primary px-6 py-3 text-base">Ask about mailbox options</Link>
      </div>
    </div>
  );
}
