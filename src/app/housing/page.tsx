import Link from "next/link";
import { FeaturedHome, greenButton } from "./shared";
import { housingMarketEnabled } from "@/lib/housing-marketplace";

export const metadata = {
  title: "Furnished Monthly Housing in Galveston",
  description: "Explore furnished Galveston residences for extended visits, temporary relocation and longer assignments. Request a quote for stays of 30 nights or more.",
  alternates: { canonical: "/housing" },
};

export default function HousingPage() {
  return <div className="mx-auto max-w-6xl px-4 py-10 sm:py-16">
    <section className="rounded-3xl border border-emerald-300/25 bg-gradient-to-br from-emerald-950 via-slate-950 to-slate-900 p-7 sm:p-12">
      <p className="text-xs font-bold uppercase tracking-[.19em] text-emerald-200">Galveston Virtual Offices · Furnished housing</p>
      <h1 className="mt-4 max-w-3xl text-4xl font-extrabold tracking-tight text-white sm:text-6xl">A place to settle in on Galveston Island.</h1>
      <p className="mt-5 max-w-2xl text-lg text-slate-200">Private furnished residences for extended visits, temporary relocation and longer assignments. Local coordination and utilities included.</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <a href="#residences" className="btn-primary">Explore residences</a>
        <Link href="/housing/hosts" className="btn-outline">For property owners</Link>
        {housingMarketEnabled("directory") && <Link href="/housing/directory" className="btn-outline">Browse the directory</Link>}
      </div>
    </section>
    <section id="residences" className="mt-10 scroll-mt-5" aria-label="Furnished residences">
      <p className="mb-5 text-sm text-slate-300">30-night minimum · Pets by prior approval · Availability and total quoted on request</p>
      <div className="grid gap-6 md:grid-cols-2">
        <FeaturedHome />
        <article className="overflow-hidden rounded-3xl bg-white text-slate-900 shadow-xl">
          <div className="grid h-64 place-content-center bg-emerald-50 p-8 text-center text-emerald-900">
            <span className="text-xs font-bold uppercase tracking-widest">Downstairs residence</span>
            <p className="mt-2 text-2xl font-extrabold">Three bedrooms</p>
            <p className="mt-2 text-sm">Photos coming after verification</p>
          </div>
          <div className="p-6">
            <h2 className="text-2xl font-extrabold">Three-bedroom residence</h2>
            <p className="mt-2 text-sm text-slate-600">3 bedrooms · 1 bath · private furnished residence</p>
            <p className="mt-2 text-sm text-slate-600">Includes laundry and utilities. Guest capacity, access details and availability confirmed by our team.</p>
            <Link href="/housing/inquiry?residence=three-bedroom-residence" className={`${greenButton} mt-5`}>Request dates &amp; a quote</Link>
          </div>
        </article>
      </div>
    </section>
    <p className="mt-6 text-sm text-slate-300">A housing inquiry is not a booking. Dates, fees, occupancy and rental terms are confirmed before payment.</p>
  </div>;
}
