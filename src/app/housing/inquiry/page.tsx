import Link from "next/link";
import { randomUUID } from "node:crypto";
import { galvestonToday, housingRequestNonce, housingResidence, residences } from "@/lib/housing-intake";
import { requestHousingStay } from "../actions";
import { ContactFields, greenButton, InquiryStatus, lightField, whitePanel } from "../shared";
import { InquirySubmit } from "../submit-button";

// The nonce belongs to this request, never a cached/static page.
export const dynamic = "force-dynamic";
export const metadata = { title: "Request a Furnished Housing Quote", robots: { index: false, follow: true } };

export default async function HousingInquiryPage({ searchParams }: {
  searchParams: Promise<{ sent?: string; error?: string; request?: string; residence?: string }>;
}) {
  const query = await searchParams;
  const choice = housingResidence(query.residence);
  const submitted = query.sent === "1" || query.sent === "email" || query.sent === "received";
  const nonce = (query.error ? housingRequestNonce(query.request) : undefined) ?? randomUUID();
  return <div className="mx-auto max-w-3xl px-4 py-10">
    <Link href={choice === "cruisers-getaway" ? "/housing/cruisers-getaway" : "/housing"} className="text-sm font-semibold text-emerald-200 underline">Back to furnished residences</Link>
    <section id="inquiry" className={`${whitePanel} mt-4 scroll-mt-5`}>
      <h1 className="text-3xl font-extrabold">Request a housing quote</h1>
      <p className="mb-5 mt-2 text-slate-600">Send your preferred dates and party size. A housing coordinator will review occupancy, availability and your total before payment. Minimum stay is 30 nights.</p>
      <InquiryStatus sent={query.sent} error={query.error} />
      {!submitted && <form action={requestHousingStay} className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold sm:col-span-2">Residence
          <select name="residence" defaultValue={choice ?? ""} required className={lightField}>
            <option value="" disabled>Choose a residence</option>
            {Object.entries(residences).map(([slug, r]) => <option value={slug} key={slug}>{r.name}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold">Move-in<input name="arrival" type="date" min={galvestonToday()} required className={lightField} /></label>
        <label className="text-sm font-semibold">Move-out<input name="departure" type="date" min={galvestonToday()} required className={lightField} /></label>
        <label className="text-sm font-semibold">Guests<input name="guests" type="number" min={1} max={20} defaultValue={1} required className={lightField} /></label>
        <label className="text-sm font-semibold">Pets<select name="pets" className={lightField}><option value="none">No pets</option><option value="approval">Request approval for pets</option></select></label>
        <ContactFields />
        <input type="hidden" name="requestNonce" value={nonce} />
        <div className="sm:col-span-2"><InquirySubmit className={`${greenButton} w-full sm:w-auto`}>Send housing inquiry</InquirySubmit><p className="mt-2 text-xs text-slate-600">This is a request only. No booking or payment occurs.</p></div>
      </form>}
    </section>
  </div>;
}
