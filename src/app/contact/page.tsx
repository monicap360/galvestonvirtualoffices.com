import { publicPageMetadata } from "@/lib/public-page-metadata";
import Link from "next/link";
import { submitContact } from "@/app/orders/actions";
import { getMailboxPlans, getOffices, getServices } from "@/lib/catalog";
import { parsePricingInquiry, pricingInquiries } from "@/lib/pricing-inquiry";
import { findTechnologyOffer } from "@/lib/technology-catalog";
import { getTenant } from "@/lib/tenant";

export const metadata = publicPageMetadata("/contact", "Contact",
  "Contact Galveston Virtual Offices at 3501 Winnie St for mailbox, business address, private workspace and AI support questions.",
);

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string; error?: string; quote?: string; item?: string; technology?: string }>;
}) {
  const { sent, error, quote, item, technology } = await searchParams;
  const inquiry = parsePricingInquiry(quote);
  const details = inquiry ? pricingInquiries[inquiry] : undefined;
  const catalog = !inquiry || typeof item !== "string" || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(item)
    ? []
    : await (inquiry === "office" ? getOffices() : inquiry === "mailbox" ? getMailboxPlans() : getServices("web_platform"));
  const product = catalog.find((entry) => entry.id === item)?.name;
  const selectedTech = typeof technology === "string" ? findTechnologyOffer(technology) : undefined;
  const subject = selectedTech ? ("Technology service — " + selectedTech.title).slice(0, 160) : details ? (product ? `${details.label} — ${product}` : details.label).slice(0, 160) : undefined;
  const tenant = await getTenant();

  return (
    <div className="mx-auto max-w-2xl px-4 py-14">
      <h1 className="text-3xl font-bold text-white">{selectedTech ? "Request technology service" : details ? "Request pricing" : "Get in touch"}</h1>
      <p className="mt-3 text-slate-400">
        {selectedTech ? `Tell us about your needs for ${selectedTech.title}. We’ll confirm availability and scope before any payment. This form sends a request; it does not book an appointment.` : details?.prompt ?? "Questions about a mailbox, office, or a custom platform? Send us a note and we’ll follow up."}
      </p>
      {tenant?.mailing_address && (
        <p className="mt-2 text-sm text-slate-400">{tenant.mailing_address}</p>
      )}

      <p className="mt-3 text-sm text-slate-400">
        Need account access? <Link href="/signup" className="text-violet-300 underline">Create an account</Link>{" "}
        or <Link href="/login" className="text-violet-300 underline">sign in</Link>.
      </p>
      {error && (
        <p role="alert" className="mt-4 text-red-300">
          {error === "invalid"
            ? "Check your name, email, and message, then try again."
            : "We couldn't save your message. Please try again."}
        </p>
      )}
      {sent === "1" || sent === "email" ? (
        <div role="status" className="card mt-8 p-6">
          {selectedTech ? (
            <>
              <p className="text-violet-300">Your technology service request was received.</p>
              <p className="mt-2 text-sm text-slate-400">No appointment was booked or payment collected. We’ll contact you to confirm the next steps.</p>
              {sent !== "email" && <p className="mt-2 text-sm text-slate-400">Your request was saved. The confirmation email was unavailable.</p>}
            </>
          ) : (
            <>
              <p className="text-violet-300">Thanks! Your message has been received — we&apos;ll be in touch shortly.</p>
              <p className="mt-2 text-sm text-slate-400">
                {sent === "email" ? "A confirmation email was requested for the address you entered." : "Your message was saved. The confirmation email was unavailable."}
              </p>
            </>
          )}
        </div>
      ) : (
        <form action={submitContact} className="card mt-8 space-y-4 p-6">
          {selectedTech && <input type="hidden" name="technology" value={selectedTech.slug} />}
          <input type="text" name="website" tabIndex={-1} autoComplete="off" hidden />
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="name">Name</label>
              <input id="name" name="name" maxLength={120} required className="input" />
            </div>
            <div>
              <label className="label" htmlFor="email">Email</label>
              <input id="email" name="email" type="email" maxLength={254} required className="input" />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="phone">Phone (optional)</label>
              <input id="phone" name="phone" type="tel" maxLength={40} className="input" />
            </div>
            <div>
              <label className="label" htmlFor="subject">Subject</label>
              <input id="subject" name="subject" defaultValue={subject} maxLength={160} className="input" />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="message">Message</label>
            <textarea id="message" name="message" defaultValue={selectedTech ? `I would like to arrange ${selectedTech.title}.\nAppointment preference (remote/in person): \nWhat I need help with: ` : undefined} rows={5} maxLength={4000} required className="input" />
          </div>
          <button className="btn-primary">{selectedTech || details ? "Send service request" : "Send message"}</button>
        </form>
      )}
    </div>
  );
}
