import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getProfile } from "@/lib/session";
import { getTenant } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { housingDraftOwner, housingMarketEnabled, type HousingDraft } from "@/lib/housing-marketplace";
import { greenButton, lightField, whitePanel } from "../../shared";
import { InquirySubmit } from "../../submit-button";
import { saveHousingDraft } from "./actions";

export const metadata = { title: "My Housing Drafts", robots: { index: false, follow: false } };

type ExistingDraft = HousingDraft & { id: string };

function DraftForm({ draft }: { draft?: ExistingDraft }) {
  return <form action={saveHousingDraft} className="grid gap-4 sm:grid-cols-2">
    {draft && <input type="hidden" name="draftId" value={draft.id} />}
    <input type="text" name="website" tabIndex={-1} autoComplete="off" hidden />
    <label className="text-sm font-semibold sm:col-span-2">Property name<input required name="title" minLength={3} maxLength={100} defaultValue={draft?.title} className={lightField} /></label>
    <label className="text-sm font-semibold sm:col-span-2">Public description<textarea required name="description" minLength={8} maxLength={3000} defaultValue={draft?.description} rows={4} className={lightField} /><span className="mt-1 block text-xs font-normal text-slate-600">Do not include the exact address, contact details or access information in this description.</span></label>
    <label className="text-sm font-semibold">City<input required name="city" minLength={2} maxLength={80} defaultValue={draft?.city ?? "Galveston"} className={lightField} /></label>
    <label className="text-sm font-semibold">State code<input required name="region" pattern="[A-Za-z]{2}" maxLength={2} defaultValue={draft?.region ?? "TX"} className={lightField} /></label>
    <label className="text-sm font-semibold">Bedrooms<input required name="bedrooms" type="number" min={0} max={20} defaultValue={draft?.bedrooms ?? 1} className={lightField} /></label>
    <label className="text-sm font-semibold">Bathrooms<input required name="bathrooms" type="number" min={0.5} max={20} step={0.5} defaultValue={draft?.bathrooms ?? 1} className={lightField} /></label>
    <label className="text-sm font-semibold">Maximum guests<input required name="maxGuests" type="number" min={1} max={50} defaultValue={draft?.max_guests ?? 2} className={lightField} /></label>
    <label className="text-sm font-semibold">Minimum nights<input required name="minimumNights" type="number" min={30} max={365} defaultValue={draft?.minimum_nights ?? 30} className={lightField} /></label>
    <label className="flex items-start gap-2 text-sm font-semibold sm:col-span-2"><input type="checkbox" name="pets" value="yes" defaultChecked={draft?.allows_pets_by_approval} className="mt-1" />Pets considered with prior approval</label>
    <label className="flex items-start gap-2 text-sm font-semibold sm:col-span-2"><input type="checkbox" name="authority" value="yes" required className="mt-1" />I am authorized to list this property.</label>
    <div className="sm:col-span-2"><InquirySubmit className={greenButton}>{draft ? "Save changes" : "Save private draft"}</InquirySubmit></div>
  </form>;
}

export default async function HousingHostDashboard({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  if (!housingMarketEnabled("drafts")) notFound();
  const [tenant, identity, { status }] = await Promise.all([getTenant(), getProfile(), searchParams]);
  if (!identity.user) redirect("/login?next=%2Fhousing%2Fhosts%2Fdashboard");
  const owner = housingDraftOwner({ tenant, ...identity });
  if (!owner) notFound();
  const db = await createClient();
  const { data, error } = await db.from("housing_listings")
    .select("id,title,description,city,region,bedrooms,bathrooms,max_guests,minimum_nights,allows_pets_by_approval")
    .eq("tenant_id", owner.tenant_id).eq("owner_id", owner.owner_id).eq("moderation_state", "draft")
    .order("updated_at", { ascending: false }).limit(40);
  return <div className="mx-auto max-w-3xl px-4 py-10">
    <Link href="/housing/hosts" className="text-sm font-semibold text-emerald-200 underline">Back to host services</Link>
    <section className={`${whitePanel} mt-4`}>
      <h1 className="text-3xl font-extrabold">Your private housing drafts</h1>
      <p className="mt-2 text-sm text-slate-600">Save your property details here. Saving a draft doesn’t publish it, start a subscription or collect funds. Photo and publication workflows are not available here.</p>
      {status === "saved" && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-emerald-950">Draft saved. It is still private.</p>}
      {status === "invalid" && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-red-900">Check your property details and confirm you are authorized to list.</p>}
      {status === "unavailable" && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-red-900">We couldn’t save your draft. It may no longer be editable. Please try again or use the host inquiry form.</p>}
      {error ? <p role="alert" className="mt-4 text-slate-700">Draft management is unavailable. <Link href="/housing/hosts#inquiry" className="underline">Contact our team.</Link></p> : <>
        <details className="mt-6 rounded-xl border border-slate-200 p-4" open={!data?.length}>
          <summary className="mb-3 cursor-pointer font-bold">Start a new property draft</summary>
          <DraftForm />
        </details>
        {(data ?? []).map((draft) => <details key={draft.id} className="mt-4 rounded-xl border border-slate-200 p-4">
          <summary className="mb-3 cursor-pointer font-bold">{draft.title}</summary>
          <DraftForm draft={draft} />
        </details>)}
      </>}
    </section>
  </div>;
}
