import Link from "next/link";
import { randomUUID } from "node:crypto";
import { housingRequestNonce } from "@/lib/housing-intake";
import { requestHousingHost } from "../actions";
import { ContactFields, greenButton, InquiryStatus, lightField, whitePanel } from "../shared";
import { InquirySubmit } from "../submit-button";

// The nonce belongs to this request, never a cached/static page.
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Furnished Housing Directory & Storefronts for Hosts",
  description: "Ask about listing authorized furnished rentals in Galveston or creating a branded booking storefront for multiple properties.",
  alternates: { canonical: "/housing/hosts" },
};

const options = [
  { key: "directory", step: "01 · Directory", title: "Showcase your property", description: "Ask about a furnished housing directory listing with real photos, amenities and guest inquiries." },
  { key: "storefront", step: "02 · Storefront", title: "Your own branded website", description: "Request a custom quote for a guest-facing property website with photo galleries and reservation inquiries." },
  { key: "portfolio", step: "03 · Portfolio", title: "Present multiple properties", description: "Discuss a multi-unit catalog and shared inquiry workflow built for your portfolio." },
] as const;

export default async function HousingHostsPage({ searchParams }: {
  searchParams: Promise<{ sent?: string; error?: string; request?: string; product?: string }>;
}) {
  const query = await searchParams;
  const submitted = query.sent === "1" || query.sent === "email" || query.sent === "received";
  const nonce = (query.error ? housingRequestNonce(query.request) : undefined) ?? randomUUID();
  return <div className="mx-auto max-w-6xl px-4 py-10 sm:py-16">
    <Link href="/housing" className="text-sm font-semibold text-emerald-200 underline">Back to guest housing</Link>
    <section className="mt-4 rounded-3xl border border-emerald-300/25 bg-gradient-to-br from-emerald-950 to-slate-950 p-7 sm:p-12">
      <p className="text-xs font-bold uppercase tracking-[.18em] text-emerald-200">Owners &amp; authorized managers</p>
      <h1 className="mt-3 text-4xl font-extrabold tracking-tight text-white sm:text-5xl">A better storefront for furnished rentals.</h1>
      <p className="mt-4 max-w-2xl text-lg text-slate-200">Tell us about your property and the kind of storefront you need. Our team will review the listing and confirm options and pricing before enrollment.</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <a className="btn-primary" href="#inquiry">Tell us about your property</a>
        <Link className="btn-outline" href="/housing/cruisers-getaway">See a featured property</Link>
      </div>
    </section>
    <div className="mt-7 grid gap-4 md:grid-cols-3">
      {options.map(option => <article key={option.key} className={whitePanel}>
        <p className="text-xs font-bold uppercase tracking-widest text-emerald-800">{option.step}</p>
        <h2 className="mt-2 text-xl font-extrabold">{option.title}</h2>
        <p className="mt-2 text-sm text-slate-600">{option.description}</p>
        <Link href={`/housing/hosts?product=${option.key}#inquiry`} className="mt-4 inline-block font-semibold text-emerald-900 underline">Ask about this option</Link>
      </article>)}
    </div>
    <section id="inquiry" className={`${whitePanel} mx-auto mt-8 max-w-3xl scroll-mt-4`}>
      <h2 className="text-2xl font-extrabold">Host &amp; storefront inquiry</h2>
      <p className="mb-5 mt-2 text-sm text-slate-600">Tell us what you’d like to list. Sending this inquiry does not create a paid account or publish a listing.</p>
      <InquiryStatus sent={query.sent} error={query.error} host />
      {!submitted && <form action={requestHousingHost} className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold">Property name<input name="propertyName" type="text" maxLength={100} required className={lightField} /></label>
        <label className="text-sm font-semibold">City and state<input name="location" type="text" maxLength={100} required className={lightField} /></label>
        <label className="text-sm font-semibold">I’m interested in<select name="hostOption" defaultValue={options.some(({ key }) => key === query.product) ? query.product : "directory"} className={lightField}>
          <option value="directory">Directory listing</option><option value="storefront">Branded storefront</option><option value="portfolio">Multi-unit portfolio</option>
        </select></label>
        <label className="text-sm font-semibold">Number of residences<input name="units" type="number" min={1} max={99} defaultValue={1} required className={lightField} /></label>
        <ContactFields />
        <input type="hidden" name="requestNonce" value={nonce} />
        <label className="flex items-start gap-2 text-sm font-semibold sm:col-span-2"><input type="checkbox" name="authority" value="yes" required className="mt-1 accent-emerald-800" />I own the property or have permission to list it.</label>
        <div className="sm:col-span-2"><InquirySubmit className={`${greenButton} w-full sm:w-auto`}>Send host inquiry</InquirySubmit></div>
      </form>}
    </section>
  </div>;
}
