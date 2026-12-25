import { publicPageMetadata } from "@/lib/public-page-metadata";
import Link from "next/link";
import { submitContact } from "@/app/orders/actions";
import { getTenant } from "@/lib/tenant";

export const metadata = publicPageMetadata("/contact", "Contact",
  "Contact Galveston Virtual Offices at 3501 Winnie St for mailbox, business address, private workspace and AI support questions.",
);

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string; error?: string }>;
}) {
  const { sent, error } = await searchParams;
  const tenant = await getTenant();

  return (
    <div className="mx-auto max-w-2xl px-4 py-14">
      <h1 className="text-3xl font-bold text-white">Get in touch</h1>
      <p className="mt-3 text-slate-400">
        Questions about a mailbox, office, or a custom platform? Send us a note and we&apos;ll reply quickly.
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
          <p className="text-violet-300">Thanks! Your message has been received — we&apos;ll be in touch shortly.</p>
          <p className="mt-2 text-sm text-slate-400">
            {sent === "email" ? "A confirmation email was requested for the address you entered." : "Your message was saved. The confirmation email was unavailable."}
          </p>
        </div>
      ) : (
        <form action={submitContact} className="card mt-8 space-y-4 p-6">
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
              <input id="subject" name="subject" maxLength={160} className="input" />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="message">Message</label>
            <textarea id="message" name="message" rows={5} maxLength={4000} required className="input" />
          </div>
          <button className="btn-primary">Send message</button>
        </form>
      )}
    </div>
  );
}
