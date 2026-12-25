import { publicPageMetadata } from "@/lib/public-page-metadata";
import Link from "next/link";
import { getMailboxPlans, getOffices, getServices } from "@/lib/catalog";
import { price, money } from "@/lib/format";

export const metadata = publicPageMetadata("/pricing", "Galveston Virtual Mailbox & Office Pricing",
  "Compare Galveston virtual mailbox plans, forwarding options, local office pricing, and optional AI business services.",
);

export default async function PricingPage() {
  const [plans, services, offices] = await Promise.all([getMailboxPlans(), getServices(), getOffices()]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-14">
      <header className="text-center">
        <h1 className="text-3xl font-bold text-white">Simple, transparent pricing</h1>
        <p className="mx-auto mt-3 max-w-2xl text-slate-400">
          For mailbox and office plans, sign up online and pay by business check.
          Choose monthly billing or an annual mailbox plan.
        </p>
      </header>

      <section className="card mt-8 p-6">
        <h2 className="text-xl font-semibold text-white">AI &amp; technology services</h2>
        <p className="mt-2 text-slate-300">Browse individual setup services, AI agent installation, private training, packages and monthly support. View service details or ask for a quote before making any payment.</p>
        <Link href="/services/technology" className="btn-primary mt-4">View technology services &amp; pricing</Link>
      </section>

      <section className="mt-12">
        <h2 className="text-xl font-semibold text-white">Virtual mailboxes</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          {plans.map((p) => (
            <div key={p.id} className="card p-5">
              <h3 className="font-semibold text-white">{p.name}</h3>
              <div className="mt-2 text-2xl font-bold">{money(p.price_cents)}<span className="text-sm font-normal text-slate-400">/{p.interval}</span></div>
              <Link href={{ pathname: "/mailboxes", query: { plan: p.id }, hash: `plan-${p.id}` }} className="mt-3 inline-block text-sm font-semibold text-violet-300 hover:underline">Choose plan →</Link>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-xl font-semibold text-white">AI agents, marketing, websites & bundles</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((s) => (
            <div key={s.id} className="card p-5">
              <h3 className="font-semibold text-white">{s.name}</h3>
              <p className="mt-1 text-xs text-slate-400">{s.tagline}</p>
              <div className="mt-2 text-2xl font-bold">{s.category === "web_platform" ? `from ${money(s.base_price_cents)}` : price(s.base_price_cents, s.interval)}</div>
              <Link
                href={
                  s.category === "web_platform"
                    ? "/services/platforms"
                    : s.category === "ai_assistant"
                    ? "/ai-assistant"
                    : s.category === "ai_product"
                    ? "/ai-studio"
                    : "/services/marketing"
                }
                className="mt-3 inline-block text-sm font-semibold text-violet-300 hover:underline"
              >
                Learn more →
              </Link>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-xl font-semibold text-white">Office space</h2>
        <p className="mt-2 text-slate-400">
          <Link href="/offices" className="font-semibold text-violet-300 hover:underline">View office details and reserve a space →</Link>
        </p>
        {offices.length ? (
          <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {offices.map((office) => (
              <li key={office.id} className="card p-5">
                <h3 className="font-semibold text-white">{office.name}</h3>
                <p className="mt-2 text-sm text-slate-300">
                  {money(office.price_per_day_cents)} per day
                  {office.price_per_month_cents ? ` · ${money(office.price_per_month_cents)} per month` : ""}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-slate-400">
            Current office rates are unavailable. <Link href="/contact" className="underline">Ask our team about office space.</Link>
          </p>
        )}
      </section>
    </div>
  );
}
