import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getTenant } from "@/lib/tenant";
import { housingMarketEnabled } from "@/lib/housing-marketplace";
import { whitePanel } from "../shared";

export const metadata = {
  title: "Furnished Housing Directory",
  robots: { index: false, follow: true },
};

export default async function PublishedHousingDirectory() {
  if (!housingMarketEnabled("directory")) notFound();
  const tenant = await getTenant();
  if (!tenant || tenant.slug !== "galveston") notFound();

  // Use the normal session/anon client and public RLS projection, never service credentials.
  const db = await createClient();
  const { data, error } = await db.from("housing_directory")
    .select("listing_id,slug,title,description,city,region,bedrooms,bathrooms,max_guests,minimum_nights,allows_pets_by_approval")
    .eq("tenant_id", tenant.id).order("published_at", { ascending: false }).limit(40);
  return <div className="mx-auto max-w-6xl px-4 py-10">
    <Link href="/housing" className="text-sm font-semibold text-emerald-200 underline">Back to furnished housing</Link>
    <h1 className="mt-4 text-4xl font-extrabold text-white">Furnished housing directory</h1>
    <p className="mt-3 text-slate-300">Browse published residences. Our housing team confirms availability, terms and any fees.</p>
    {error ? <p role="alert" className="mt-6 text-slate-200">The directory is temporarily unavailable. <Link href="/housing" className="underline">Browse our featured residences.</Link></p>
      : !data?.length ? <p className="mt-6 text-slate-200">There are no directory listings to display yet. <Link href="/housing" className="underline">See our featured residences.</Link></p>
      : <div className="mt-6 grid gap-5 md:grid-cols-2">
        {data.map((listing) => <article key={listing.listing_id} className={whitePanel}>
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-900">{listing.city}, {listing.region}</p>
          <h2 className="mt-2 text-2xl font-extrabold">{listing.title}</h2>
          <p className="mt-2 text-sm text-slate-700">{listing.bedrooms} bedrooms · {listing.bathrooms} baths · up to {listing.max_guests} guests · {listing.minimum_nights}-night minimum</p>
          <p className="mt-3 whitespace-pre-line break-words text-slate-700">{listing.description}</p>
          {listing.allows_pets_by_approval && <p className="mt-2 text-sm text-slate-700">Pets by prior approval.</p>}
          <Link href="/contact" className="mt-4 inline-block font-semibold text-emerald-900 underline">Contact the housing team</Link>
        </article>)}
      </div>}
  </div>;
}
