import Link from "next/link";
import { technologyGroups, technologyPrice } from "@/lib/technology-catalog";

export const metadata = {
  title: "AI Agent Installation & Business Technology Services in Galveston",
  description: "Personal AI and Dot setup, device configuration, business technology consulting, automation, websites and private training in Galveston or remotely.",
  alternates: { canonical: "/services/technology" },
};

export default function TechnologyPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-14">
      <section className="card bg-gradient-to-br from-violet-500/15 to-slate-950 p-8 sm:p-12">
        <p className="text-sm font-semibold uppercase tracking-[.2em] text-violet-300">Business &amp; Technology Solutions</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-extrabold text-white sm:text-5xl">Your business. Your technology. Your AI workforce.</h1>
        <p className="mt-4 max-w-2xl text-lg text-slate-300">Bring your laptop, tablet or phone, or connect remotely. Get help setting up AI assistants, Dots, agents, software and your digital office — in English or Spanish, by appointment.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/services/technology/consultation" className="btn-primary">Request a $99 consultation</Link>
          <a href="#catalog" className="btn-outline">Browse services &amp; pricing</a>
        </div>
        <p className="mt-5 text-sm text-slate-400">Third-party accounts, software subscriptions, hosting and usage charges are separate. Advanced implementations are scoped and approved before payment.</p>
      </section>
      <nav id="catalog" aria-label="Technology service categories" className="mt-10 flex flex-wrap gap-2">
        {technologyGroups.map((g,i) => <a key={g.name} href={`#category-${i}`} className="btn-outline text-sm">{g.name}</a>)}
      </nav>
      {technologyGroups.map((g,i) => (
        <section id={`category-${i}`} key={g.name} className="mt-12 scroll-mt-6">
          <h2 className="text-2xl font-bold text-white">{g.name}</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {g.offers.map(o => (
              <article key={o.slug} className="card flex flex-col p-5">
                <h3 className="text-lg font-semibold text-white">{o.title}</h3>
                <p className="mt-2 text-2xl font-bold text-violet-300">{technologyPrice(o)}</p>
                <p className="mt-2 flex-1 text-sm text-slate-300">{o.description}</p>
                <Link href={`/services/technology/${o.slug}`} className="btn-primary mt-5 justify-center">{o.purchase === "fixed" ? "View service" : "Request pricing"}</Link>
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
