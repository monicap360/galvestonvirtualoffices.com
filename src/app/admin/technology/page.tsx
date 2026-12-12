import { requireStaff } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { money, dateLabel } from "@/lib/format";
export const metadata = {title: "Technology Orders"};
export default async function TechnologyOrders() {
  const staff = await requireStaff();
  const db = await createClient();
  const {data, error} = await db.from("technology_orders").select("id,offer_title,amount_cents,customer_name,customer_email,customer_phone,delivery,notes,payment_status,fulfillment_status,stripe_mode,receipt_accepted,staff_notice_accepted,created_at").eq("tenant_id",staff.tenant_id).order("created_at",{ascending:false}).limit(200);
  return <section>
    <h1 className="text-2xl font-bold text-white">Technology orders</h1>
    <p className="mt-2 text-slate-400">Card payments are verified before scheduling. Quote requests are in Admin → Messages.</p>
    {error && <p role="alert" className="mt-5 text-red-300">Technology orders are unavailable. Check the database migration.</p>}
    {!error && !data?.length && <p className="card mt-5 p-5">No technology orders yet.</p>}
    <div className="mt-5 grid gap-4">{(data ?? []).map(o => <article key={o.id} className="card p-5">
      <div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold text-white">{o.offer_title} · {money(o.amount_cents)}</h2><span className={o.payment_status === "paid" ? "text-emerald-300" : "text-amber-300"}>{o.payment_status} {o.stripe_mode === "test" ? "(TEST)" : ""}</span></div>
      <p className="mt-2 text-sm text-slate-300">{o.customer_name} · <a className="text-violet-300" href={`mailto:${o.customer_email}`}>{o.customer_email}</a> {o.customer_phone && `· ${o.customer_phone}`}</p>
      <p className="mt-2 text-sm text-slate-400">{o.delivery.replace("_"," ")} · {o.fulfillment_status.replaceAll("_"," ")} · {dateLabel(o.created_at)}</p>
      {o.payment_status === "paid" && <p className="mt-2 text-sm text-slate-400">Customer receipt: {o.receipt_accepted ? "accepted" : "not verified"} · Staff alert: {o.staff_notice_accepted ? "accepted" : "not verified"}</p>}
      {o.notes && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-300">{o.notes}</p>}
      <p className="mt-2 break-all text-xs text-slate-500">{o.id}</p>
    </article>)}</div>
  </section>;
}
