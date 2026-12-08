import Link from "next/link";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { PILOT_ORDER_ID, runWebsiteAssistant } from "@/lib/gvo-website-assistant";
import { submitWebsiteAssistant } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Private Website Assistant Pilot" };

export default async function WebsiteAssistantPage({
  params, searchParams,
}: {
  params: Promise<{ orderId: string }>;
  searchParams: Promise<{ receipt?: string; notice?: string }>;
}) {
  const { orderId } = await params;
  if (!PILOT_ORDER_ID.test(orderId)) notFound();
  await requireProfile("/dashboard/agents/" + orderId);
  const { receipt, notice } = await searchParams;
  const status = await runWebsiteAssistant(orderId, "status");
  const submit = submitWebsiteAssistant.bind(null, orderId);
  const heading = <>
    <Link href="/dashboard/orders" className="text-sm text-violet-300">Back to your services</Link>
    <h1 className="mt-4 text-2xl font-bold text-white">Private Website Assistant pilot</h1>
    <p className="mt-2 text-sm text-slate-300">Your workspace can answer approved questions and save callbacks to its own inbox. It does not send email or texts, publish a website widget, book appointments, or take payments.</p>
  </>;
  if (!status || status.status === "unavailable") return <div>
    {heading}
    <p role="status" className="card mt-4 p-4 text-slate-300">{status
      ? "This order is not available to use. An eligible order and a current staff-verified check payment are required."
      : "Workspace status could not be verified. No action was taken."}</p>
  </div>;
  if (status.status === "setup") return <div>
    {heading}
    <form action={submit} className="card mt-4 p-4">
      <input name="action" value="activate" type="hidden" />
      <p className="mb-3 text-sm text-slate-300">Your check payment was verified. Open your private workspace to approve answers and test it.</p>
      <button className="btn-primary">Open private workspace</button>
    </form>
  </div>;
  if (status.status !== "ready") return <div>{heading}<p role="alert">Workspace unavailable.</p></div>;

  const db = await createClient();
  const [faqs, inbox, run] = await Promise.all([
    db.from("gvo_assistant_faqs").select("question,answer,approved_at").eq("order_id", orderId).order("approved_at", { ascending: false }).limit(15),
    db.from("gvo_assistant_runs").select("receipt,question,contact_email,created_at").eq("order_id", orderId)
      .eq("outcome", "callback_queued").order("created_at", { ascending: false }).limit(20),
    receipt && PILOT_ORDER_ID.test(receipt)
      ? db.from("gvo_assistant_runs").select("receipt,outcome,answer").eq("order_id", orderId).eq("receipt", receipt).maybeSingle()
      : null,
  ]);
  return <div>
    {heading}
    {notice === "failed" && <p role="alert" className="mt-4 text-red-300">The change could not be verified. Review your workspace before retrying.</p>}
    {receipt && (!run?.data || run.error) && <p role="status" className="mt-4 text-slate-300">That receipt could not be verified.</p>}
    {run?.data && <section className="card mt-4 space-y-2 p-4" role="status">
      <h2 className="font-semibold text-white">Run receipt</h2>
      <p className="text-sm text-slate-200">{run.data.outcome === "answered" ? run.data.answer
        : run.data.outcome === "callback_queued" ? "Callback saved to this workspace. No message was sent."
          : "There is no approved answer to that exact question. You can save a callback with permission."}</p>
      <p className="break-all text-xs text-slate-400">{run.data.receipt}</p>
    </section>}
    <div className="mt-4 grid gap-4 xl:grid-cols-2">
      <form action={submit} className="card space-y-3 p-4">
        <h2 className="font-semibold text-white">Approve an answer</h2>
        <input name="action" value="approve_faq" type="hidden" />
        <label className="label">Question <input name="question" className="input" maxLength={240} required /></label>
        <label className="label">Approved answer <textarea name="answer" className="input" maxLength={1200} required /></label>
        <button className="btn-primary">Save approved answer</button>
      </form>
      <form action={submit} className="card space-y-3 p-4">
        <h2 className="font-semibold text-white">Test an answer</h2>
        <p className="text-sm text-slate-300">Uses the exact approved question, ignoring case and extra spaces.</p>
        <input name="action" value="ask" type="hidden" />
        <input name="key" value={randomUUID()} type="hidden" />
        <label className="label">Question <input name="question" className="input" maxLength={240} required /></label>
        <button className="btn-primary">Run private test</button>
      </form>
      <form action={submit} className="card space-y-3 p-4">
        <h2 className="font-semibold text-white">Save an internal callback</h2>
        <input name="action" value="callback" type="hidden" />
        <input name="key" value={randomUUID()} type="hidden" />
        <label className="label">Question <input name="question" className="input" maxLength={240} required /></label>
        <label className="label">Contact email <input name="email" className="input" type="email" maxLength={254} required /></label>
        <label className="flex gap-2 text-sm text-slate-300"><input name="consent" type="checkbox" required /> The contact asked to be followed up with.</label>
        <button className="btn-primary">Save callback to workspace</button>
      </form>
      <section className="card space-y-2 p-4">
        <h2 className="font-semibold text-white">Approved answers</h2>
        {faqs.error ? <p role="alert">Approved answers could not be read.</p> :
          faqs.data?.length ? <ul className="space-y-2 text-sm text-slate-300">
            {faqs.data.map((f) => <li key={f.question}><strong>{f.question}</strong><p>{f.answer}</p></li>)}
          </ul> : <p className="text-sm text-slate-300">No approved answers yet.</p>}
      </section>
    </div>
    <section className="card mt-4 space-y-3 p-4">
      <h2 className="font-semibold text-white">Private callback inbox</h2>
      {inbox.error ? <p role="alert">The callback inbox could not be read.</p> :
        inbox.data?.length ? <ul className="space-y-3 text-sm text-slate-300">
          {inbox.data.map((r) => <li key={r.receipt}><strong>{r.question}</strong><p>{r.contact_email}</p>
            <p className="break-all text-xs text-slate-400">{r.receipt}</p></li>)}
        </ul> : <p className="text-sm text-slate-300">No callbacks saved.</p>}
    </section>
  </div>;
}
