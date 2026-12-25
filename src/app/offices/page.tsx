import { publicPageMetadata } from "@/lib/public-page-metadata";
import Image from "next/image";
import Link from "next/link";
import { getOffices } from "@/lib/catalog";
import { createBooking } from "@/app/orders/actions";
import { money } from "@/lib/format";
import { pricingInquiryHref } from "@/lib/pricing-inquiry";

export const metadata = publicPageMetadata("/offices", "Private Offices & Coworking in Galveston, TX",
  "Explore private office space and coworking desks for women entrepreneurs and professionals in Galveston. Compare spaces and request availability.",
);

export default async function OfficesPage() {
  const offices = await getOffices();

  return (
    <div className="mx-auto max-w-6xl px-4 py-14">
      <header className="max-w-2xl">
        <span className="badge border border-pink-400/30 bg-pink-400/15 text-pink-200">♀ Women-only workspace</span>
        <h1 className="mt-3 text-3xl font-bold text-white">Private office &amp; desks for women</h1>
        <p className="mt-3 text-slate-400">
          Our Galveston office space is a <strong className="text-pink-200">women-only workspace</strong> — a private
          office and coworking desks reserved for women entrepreneurs and professionals. Compare the available spaces
          and daily rates below. For a monthly arrangement or special dates, ask us for a quote before you reserve.
        </p>
        <p className="mt-2 text-sm text-slate-500">
          (Our virtual mailbox, assistants, AI agents, and marketing services are open to everyone.)
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="#workspace-options" className="btn-primary">See spaces and rates</Link>
          <Link href={pricingInquiryHref("office")} className="btn-outline">Request pricing &amp; availability</Link>
        </div>
        <Link href="/offices/agreement" className="mt-4 inline-block text-sm font-semibold text-violet-300 underline underline-offset-4">
          Review the coworking agreement
        </Link>
      </header>

      <section id="private-team-workspace" className="mt-10 scroll-mt-6" aria-labelledby="meeting-space-heading">
        <div className="max-w-2xl">
          <span className="badge border border-emerald-400/30 bg-emerald-400/10 text-emerald-200">3501 Winnie St · Galveston</span>
          <h2 id="meeting-space-heading" className="mt-3 text-2xl font-semibold text-white">
            Private Team Workspace on Winnie Street
          </h2>
          <p className="mt-2 text-slate-300">
            Bring your team together for a workday, a client meeting, or a staff training session.
            See the open layout below, then tell us your team size and preferred dates.
            Ask about one-time, recurring, or monthly arrangements.
          </p>
          <Link href={pricingInquiryHref("office")} className="btn-primary mt-5 inline-flex">
            Request a tour &amp; quote
          </Link>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <figure className="overflow-hidden rounded-2xl border border-white/10 bg-white/5">
            <Image
              src="/images/meeting-space/IMG_3201.jpeg"
              alt="Wide view of the Winnie Street workspace, showing the desk and open areas on either side"
              width={1320}
              height={839}
              sizes="(min-width: 1024px) 552px, (min-width: 768px) 50vw, 100vw"
              className="aspect-[4/3] w-full object-cover"
              priority
            />
            <figcaption className="px-4 py-3 text-sm text-slate-300">Wide view of the Winnie Street workspace.</figcaption>
          </figure>
          <figure className="overflow-hidden rounded-2xl border border-white/10 bg-white/5">
            <Image
              src="/images/meeting-space/IMG_3202.jpeg"
              alt="Second angle of the Winnie Street workspace, looking toward its open floor and windows"
              width={1320}
              height={970}
              sizes="(min-width: 1024px) 552px, (min-width: 768px) 50vw, 100vw"
              className="aspect-[4/3] w-full object-cover"
            />
            <figcaption className="px-4 py-3 text-sm text-slate-300">A second angle across the open floor.</figcaption>
          </figure>
        </div>

        <div className="card mt-5 overflow-hidden">
          <Image
            src="/images/meeting-space/3501-winnie-street-map.webp"
            alt="Street map of Galveston with Galveston Virtual Offices pinned at 3501 Winnie Street near 35th Street"
            width={1200}
            height={800}
            sizes="(min-width: 1152px) 1120px, 100vw"
            className="h-auto w-full"
          />
          <p className="px-4 pt-3 text-xs text-slate-400">Map © 2026 Esri and its licensors. Sources: Esri, DeLorme, HERE, USGS, Intermap, iPC, NRCAN, Esri Japan, METI, Esri China (Hong Kong), Esri (Thailand), MapmyIndia, TomTom.</p>
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="text-sm text-slate-300">3501 Winnie St, Galveston, TX 77550</p>
            <a href="https://www.google.com/maps/dir/?api=1&amp;destination=3501%20Winnie%20St%2C%20Galveston%2C%20TX%2077550" target="_blank" rel="noopener noreferrer" className="btn-outline">
              Get directions
            </a>
          </div>
        </div>
      </section>

      <section id="workspace-options" className="mt-12 scroll-mt-6" aria-labelledby="workspace-options-heading">
        <h2 id="workspace-options-heading" className="text-2xl font-bold text-white">Workspace options</h2>
        {offices.length === 0 ? (
          <p className="mt-10 rounded-lg bg-amber-400/10 text-amber-300 border border-amber-400/20 px-4 py-3">
            Current spaces are unavailable to view. Request pricing to check your dates.
          </p>
        ) : (
          <div className="mt-10 grid gap-6 lg:grid-cols-2">
            {offices.map((o) => (
              <div key={o.id} className="card p-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <span className="badge bg-violet-400/10 text-violet-200 border border-violet-400/30">{o.type}</span>
                    <h2 className="mt-2 text-xl font-semibold text-white">{o.name}</h2>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-bold text-white">{money(o.price_per_day_cents)}<span className="text-sm font-normal text-slate-400">/day</span></div>
                    {o.price_per_month_cents && (
                      <div className="text-sm text-slate-400">{money(o.price_per_month_cents)}/mo</div>
                    )}
                  </div>
                </div>
                <p className="mt-3 text-sm text-slate-400">{o.description}</p>
                <p className="mt-2 text-xs text-slate-400">
                  Seats {o.capacity}{o.size_sqft ? ` · ${o.size_sqft} sq ft` : ""}
                </p>

                <form action={createBooking} className="mt-5 grid grid-cols-2 gap-3 border-t border-white/10 pt-5">
                  <input type="hidden" name="office_id" value={o.id} />
                  <div>
                    <label className="label" htmlFor={`start-${o.id}`}>From</label>
                    <input id={`start-${o.id}`} name="start_date" type="date" required className="input" />
                  </div>
                  <div>
                    <label className="label" htmlFor={`end-${o.id}`}>To</label>
                    <input id={`end-${o.id}`} name="end_date" type="date" required className="input" />
                  </div>
                  <button className="btn-primary col-span-2 mt-1">Request reservation &amp; invoice</button>
                </form>
                <Link href={pricingInquiryHref("office", o.id)} className="mt-4 block text-center text-sm font-semibold text-violet-300 underline">
                  Request pricing for {o.name}
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
