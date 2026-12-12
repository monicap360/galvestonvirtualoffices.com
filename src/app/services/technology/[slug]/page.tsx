import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { findTechnologyOffer, technologyPrice } from "@/lib/technology-catalog";
import { allowedTechnologyOrigin, checkoutPublishableKey } from "@/lib/technology-payments";
import { getTenant } from "@/lib/tenant";
import Checkout from "./checkout";

export async function generateMetadata({params}: {params: Promise<{slug: string}>}) {
  const {slug} = await params;
  const offer = findTechnologyOffer(slug);
  return {title: offer?.title || "Technology services", alternates: {canonical: `/services/technology/${slug}`}};
}
export default async function OfferPage({params}: {params: Promise<{slug: string}>}) {
  const offer = findTechnologyOffer((await params).slug);
  if (!offer) notFound();
  const tenant = await getTenant();
  const requestHeaders = await headers();
  const host = requestHeaders.get("host");
  const testOrigin = process.env.GVO_TECH_TEST_ORIGIN;
  const testHost = testOrigin ? new URL(testOrigin).host : null;
  const origin = host && host === testHost ? testOrigin! : "https://" + host;
  const key = tenant?.slug === "galveston" && offer.purchase === "fixed" && allowedTechnologyOrigin(origin)
    ? checkoutPublishableKey() : null;
  return <div className="mx-auto max-w-4xl px-4 py-14">
    <Link href="/services/technology" className="text-sm font-semibold text-violet-300">← All technology services</Link>
    <div className="mt-6 grid gap-6 md:grid-cols-2">
      <section className="card h-fit p-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-violet-300">Business &amp; Technology Solutions</p>
        <h1 className="mt-3 text-3xl font-bold text-white">{offer.title}</h1>
        <p className="mt-3 text-3xl font-bold text-violet-300">{technologyPrice(offer)}</p>
        <p className="mt-4 text-slate-300">{offer.description}</p>
        <p className="mt-4 text-sm text-slate-400">In-person and remote appointments. English &amp; Spanish. Customer-owned accounts and third-party fees are separate.</p>
        {offer.interval === "month" && <p className="mt-3 text-sm text-slate-300">Covers one month only; no automatic recurring charge. Renew by contacting us or purchasing the next month.</p>}
      </section>
      {key ? <div>{process.env.GVO_STRIPE_MODE === "test" && <p className="mb-3 rounded-lg border border-amber-400/30 p-3 text-amber-300">TEST MODE — no real charges. Use Stripe test cards only.</p>}<Checkout slug={offer.slug} publishableKey={key}/></div> : <section className="card h-fit p-6">
        <h2 className="text-xl font-bold text-white">{offer.purchase === "quote" ? "Let’s confirm your scope first" : "Arrange your service"}</h2>
        <p className="mt-3 text-sm text-slate-300">{offer.purchase === "quote" ? "We’ll confirm compatibility, requirements, total pricing and availability before any payment." : "Online card checkout is not yet available. Contact us to arrange your appointment; no payment will be collected here."}</p>
        <Link href={`/contact?technology=${offer.slug}`} className="btn-primary mt-5 w-full justify-center">{offer.purchase === "quote" ? "Request a quote" : "Request an appointment"}</Link>
      </section>}
    </div>
  </div>;
}
