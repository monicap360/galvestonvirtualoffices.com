import Link from "next/link";
import { greenButton, whitePanel } from "../shared";
import { PhotoGallery } from "./photo-gallery";

export const metadata = {
  title: "Cruiser’s Getaway · Galveston Furnished Residence",
  description: "Tour a private furnished two-bedroom Galveston residence with two king beds, a full kitchen and upstairs porches. Monthly housing quotes by request.",
  alternates: { canonical: "/housing/cruisers-getaway" },
};

const amenities = ["Full kitchen", "Wi-Fi", "Central air conditioning", "Laundry", "Free street parking", "Upstairs porches", "Utilities included", "Pets by prior approval"];

export default function CruiserGetawayPage() {
  return <div className="bg-white text-slate-950">
    <div className="mx-auto max-w-6xl px-4 pb-24 pt-8 sm:py-14">
      <nav aria-label="Breadcrumb" className="text-sm text-slate-600"><Link href="/housing" className="underline">Furnished residences</Link> <span aria-hidden="true">›</span> Galveston</nav>
      <p className="mt-6 inline-block rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-900">Featured residence · 30+ nights</p>
      <h1 className="mt-3 text-4xl font-extrabold tracking-tight sm:text-5xl">Cruiser’s Getaway</h1>
      <p className="mb-6 mt-2 font-medium text-slate-600">Entire private upstairs residence in Galveston, Texas</p>
      <PhotoGallery />
      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1.5fr)_minmax(300px,1fr)]">
        <div className="divide-y divide-slate-200">
          <section className="pb-6">
            <h2 className="text-2xl font-extrabold">Make yourself at home on Galveston Island.</h2>
            <p className="mt-3 text-slate-700">Settle into a fully furnished home with a full kitchen, two king bedrooms and private upstairs porches for longer assignments, temporary relocation or an extended visit.</p>
            <ul className="mt-4 flex flex-wrap gap-2">{["4 guests", "2 bedrooms", "2 king beds", "1 bathroom", "1,113 sq. ft."].map((item) => <li key={item} className="rounded-lg border border-emerald-100 bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-emerald-950">{item}</li>)}</ul>
          </section>
          <section className="py-6">
            <h2 className="text-2xl font-extrabold">Where you’ll sleep</h2>
            <div className="mt-4 grid grid-cols-2 gap-3">{[1, 2].map((n) => <div className="rounded-2xl border border-slate-200 p-4" key={n}><h3 className="font-bold">Bedroom {n}</h3><p className="text-sm text-slate-600">One king bed</p></div>)}</div>
          </section>
          <section className="py-6">
            <h2 className="text-2xl font-extrabold">What this home offers</h2>
            <ul className="mt-4 grid grid-cols-2 gap-3 text-sm text-slate-700">{amenities.map((a) => <li key={a}><span aria-hidden="true" className="mr-2 text-emerald-800">✓</span>{a}</li>)}</ul>
          </section>
          <section className="py-6">
            <h2 className="text-2xl font-extrabold">Things to know</h2>
            <ul className="mt-3 space-y-2 text-slate-700">
              <li><strong>Minimum stay:</strong> 30 nights.</li>
              <li><strong>Access:</strong> Upstairs; stairs required.</li>
              <li><strong>Arrival:</strong> Our housing team coordinates arrival details after a stay is confirmed.</li>
            </ul>
          </section>
        </div>
        <aside className={`${whitePanel} self-start lg:sticky lg:top-6`}>
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">Furnished monthly stays</p>
          <h2 className="mt-2 text-2xl font-extrabold">Request a housing quote</h2>
          <p className="mt-3 text-sm text-slate-600">Share your dates and guest count. We’ll confirm availability and an itemized quote before any payment.</p>
          <Link href="/housing/inquiry?residence=cruisers-getaway" className={`${greenButton} mt-5 w-full`}>Request dates &amp; a quote</Link>
          <p className="mt-3 text-center text-xs text-slate-600">No charge or booking when you inquire.</p>
        </aside>
      </div>
    </div>
    <div className="sticky bottom-0 z-10 border-t border-slate-200 bg-white p-3 shadow-lg lg:hidden">
      <Link href="/housing/inquiry?residence=cruisers-getaway" className={`${greenButton} w-full`}>Request dates &amp; a quote</Link>
    </div>
  </div>;
}
