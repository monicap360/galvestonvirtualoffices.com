import Image from "next/image";
import Link from "next/link";

export const houseImages = [
  { src: "/housing/cruisers-getaway-kitchen.webp", alt: "Cruiser’s Getaway kitchen with white cabinetry and a stainless refrigerator", width: 720, height: 480 },
  { src: "/housing/cruisers-getaway-bedroom.webp", alt: "Cruiser’s Getaway bedroom with a king bed and tall windows", width: 720, height: 480 },
] as const;

export const lightField = "mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base text-slate-950 focus-visible:outline-2 focus-visible:outline-emerald-700";
export const greenButton = "inline-flex min-h-11 items-center justify-center rounded-xl bg-emerald-800 px-4 py-3 text-center text-sm font-bold text-white hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800";
export const whitePanel = "rounded-3xl border border-emerald-100 bg-white p-5 text-slate-900 shadow-xl shadow-emerald-950/10 sm:p-7";

export function ContactFields() {
  return <>
    <input type="text" name="website" tabIndex={-1} autoComplete="off" hidden />
    <label className="block text-sm font-semibold">Name<input type="text" name="name" maxLength={120} autoComplete="name" required className={lightField} /></label>
    <label className="block text-sm font-semibold">Email<input type="email" name="email" maxLength={254} autoComplete="email" required className={lightField} /></label>
    <label className="block text-sm font-semibold">Phone (optional)<input type="tel" name="phone" maxLength={40} autoComplete="tel" className={lightField} /></label>
    <label className="block text-sm font-semibold sm:col-span-2">Notes (optional)<textarea name="notes" rows={3} maxLength={1000} className={lightField} /><span className="mt-1 block text-xs font-normal text-slate-600">Please don’t include medical records, account numbers, or payment details.</span></label>
  </>;
}

export function InquiryStatus({ sent, error, host }: { sent?: string; error?: string; host?: boolean }) {
  if (sent === "1" || sent === "email" || sent === "received") {
    return <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950">
      <p className="font-bold">{sent === "received" ? "Your inquiry was already received." : "Your inquiry was received."}</p>
      <p className="mt-1 text-sm">{host
        ? "Our team will follow up about your property. No listing was published or payment collected."
        : "Our housing team will confirm availability and send a quote. No stay has been booked or payment collected."}</p>
      {sent === "1" && <p className="mt-2 text-xs">It was saved, but a confirmation email was unavailable.</p>}
    </div>;
  }
  if (error === "invalid" || error === "save") {
    return <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">{error === "save"
      ? "Your inquiry could not be saved. Please try again or call (409) 402-7908."
      : host
        ? "Check your contact and property details, and confirm that you are authorized to list the property."
        : "Check your contact details and dates. Stays require at least 30 nights. Cruiser’s Getaway sleeps up to four."}</p>;
  }
  return null;
}

export function FeaturedHome() {
  return <article className="overflow-hidden rounded-3xl bg-white text-slate-900 shadow-xl">
    <Image src={houseImages[0].src} alt={houseImages[0].alt} width={houseImages[0].width} height={houseImages[0].height} sizes="(min-width: 768px) 48vw, 100vw" className="h-64 w-full object-cover object-center" />
    <div className="p-6">
      <p className="text-xs font-bold uppercase tracking-widest text-emerald-800">Featured · Upstairs</p>
      <h2 className="mt-2 text-2xl font-extrabold">Cruiser’s Getaway</h2>
      <p className="mt-2 text-sm text-slate-600">2 bedrooms · 2 king beds · 1 bath · up to 4 guests</p>
      <p className="mt-2 text-sm text-slate-600">Private, fully furnished residence with a full kitchen and upstairs porches. Stairs required.</p>
      <Link href="/housing/cruisers-getaway" className={`${greenButton} mt-5`}>View property &amp; request dates</Link>
    </div>
  </article>;
}
