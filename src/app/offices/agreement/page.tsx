import Link from "next/link";
import { coworkingAgreement } from "./agreement-text";

export const metadata = {
  title: "Coworking Space Agreement | Review Copy",
  robots: { index: false, follow: true },
};

export default function CoworkingAgreementPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 print:max-w-none print:py-0">
      <header className="print:mb-6">
        <Link href="/offices" className="text-sm font-semibold text-violet-300 underline print:hidden">
          Back to office spaces
        </Link>
        <h1 className="mt-4 text-3xl font-bold text-white print:text-black">Coworking Space Agreement</h1>
        <p className="mt-2 text-slate-300 print:text-black">Galveston Virtual Offices · Review copy</p>
        <p className="mt-4 rounded-lg border border-violet-400/35 p-4 text-sm text-slate-200 print:border-black print:text-black">
          This copy is for review. The final agreement contains your confirmed reservation or membership details and
          any applicable fees. Browsing this page or requesting a reservation does not sign the agreement.
        </p>
      </header>

      <div className="mt-8 space-y-7">
        {coworkingAgreement.map(({ title, paragraphs }) => (
          <section key={title} className="border-b border-white/10 pb-6 print:border-gray-400">
            <h2 className="text-lg font-semibold text-white print:text-black">{title}</h2>
            {paragraphs.map((paragraph, index) => (
              <p key={index} className="mt-2 break-words text-sm leading-relaxed text-slate-300 print:text-black">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </div>

      <nav aria-label="Agreement resources" className="mt-8 flex flex-wrap gap-4 text-sm font-semibold print:hidden">
        <Link href="/contact" className="text-violet-300 underline">Ask about the final agreement</Link>
        <Link href="/mailboxes" className="text-violet-300 underline">Mailbox setup</Link>
        <a href="https://about.usps.com/forms/ps1583.pdf" className="text-violet-300 underline">USPS Form 1583</a>
      </nav>
    </div>
  );
}
