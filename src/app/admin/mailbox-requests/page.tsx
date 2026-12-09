import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/session";
import { mailboxFilter, mailboxPage, mailboxPlans, matchMailboxInvoices, selectMailboxPlans } from "@/lib/mailbox-request-view";

export const metadata = { title: "Pending Mailbox Requests", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
const size = 50;
const time = new Intl.DateTimeFormat("en-US",{timeZone:"America/Chicago",dateStyle:"medium",timeStyle:"short"});
const listUrl = (plan: string | null, page = 1) => {
  const params = new URLSearchParams();
  if (plan) params.set("plan",plan);
  if (page > 1) params.set("page",String(page));
  return "/admin/mailbox-requests"+(params.size ? "?"+params.toString() : "");
};

export default async function MailboxRequests({searchParams}:{searchParams:Promise<{plan?:string|string[];page?:string|string[]}>}) {
  const {tenant_id} = await requireStaff();
  const supabase = await createClient();
  const params = await searchParams;
  const filter = mailboxFilter(params.plan);
  const page = mailboxPage(params.page);
  const first = (page - 1) * size;

  const {data: plans, error: planError} = await supabase.from("mailbox_plans").select("id,name")
    .eq("tenant_id",tenant_id);
  const planNames = new Map((plans ?? []).map(p=>[p.id,p.name]));
  const planIds = filter ? selectMailboxPlans(plans ?? [],filter) : null;
  const invalid = params.plan !== undefined && !filter;
  let q = supabase.from("mailbox_subscriptions").select("id,user_id,plan_id,created_at",{count:"exact"})
    .eq("tenant_id",tenant_id).eq("status","pending");
  if (planIds?.length) q = q.in("plan_id",planIds);
  const {data, count, error} = !planError && !invalid && (planIds===null || planIds.length)
    ? await q.order("created_at",{ascending:false}).order("id",{ascending:false}).range(first,first+size-1)
    : {data:[],count:0,error:null};
  const rows = data ?? [];
  const ids = rows.map(r=>r.id);
  const userIds = [...new Set(rows.map(r=>r.user_id))];

  const [customers,invoices] = rows.length ? await Promise.all([
    supabase.from("profiles").select("id,full_name,email").eq("tenant_id",tenant_id).in("id",userIds),
    supabase.from("invoices").select("related_id,related_type,user_id,reference,status")
      .eq("tenant_id",tenant_id).eq("related_type","subscription").in("related_id",ids)
      .order("created_at",{ascending:false}).order("id",{ascending:false}),
  ]) : [{data:[],error:null},{data:[],error:null}];
  const profiles = new Map((customers.data ?? []).map(c=>[c.id,c]));
  const matches = matchMailboxInvoices(rows,invoices.data ?? []);

  return <div>
    <h1 className="text-2xl font-bold text-white">Pending mailbox requests</h1>
    <p className="mt-1 text-slate-400">Current requests, including requests with no invoice. Pending does not mean paid or active.</p>
    <nav className="mt-4 flex flex-wrap gap-2" aria-label="Filter by mailbox plan">
      <Link className="btn-outline" aria-current={!filter && !invalid ? "page" : undefined} href={listUrl(null)}>All plans</Link>
      {Object.entries(mailboxPlans).map(([slug,label])=>
        <Link key={slug} className="btn-outline" aria-current={filter===slug ? "page" : undefined} href={listUrl(slug)}>{label}</Link>
      )}
    </nav>
    {invalid ? <p role="alert" className="mt-5">Unknown mailbox plan. Choose one of the filters above.</p>
      : (planError || error) ? <p role="alert" className="mt-5">Requests could not be loaded. Try again.</p> : <>
      <p className="mt-5 font-semibold text-white">{count ?? rows.length} pending · {filter ? mailboxPlans[filter] : "All plans"}</p>
      {customers.error && <p role="alert">Customer names could not be loaded.</p>}
      {invoices.error && <p role="alert">Invoice status could not be loaded.</p>}
      {!rows.length && <p className="mt-3 text-slate-400">{page===1 ? "No pending requests for this view." : "No requests on this page."}</p>}
      <ul className="mt-3 space-y-3">
        {rows.map(row=>{
          const person = profiles.get(row.user_id);
          const invoice = matches.get(row.id);
          return <li key={row.id} className="card p-4">
            <p className="font-semibold text-white break-words">{person?.full_name || person?.email || "Customer name unavailable"}</p>
            <p className="text-sm text-slate-300">{planNames.get(row.plan_id) || "Mailbox plan unavailable"} · {time.format(new Date(row.created_at))} CT</p>
            <p className="text-sm text-slate-400">{invoices.error ? "Invoice status unavailable" : invoice ? `Invoice ${invoice.reference} · ${invoice.status.replaceAll("_"," ")}` : "No invoice recorded"}</p>
          </li>;
        })}
      </ul>
      <div className="mt-4 flex flex-wrap gap-3">
        {page>1 && <Link className="btn-outline" href={listUrl(filter,page-1)}>Previous page</Link>}
        {(count ?? 0)>first+rows.length && rows.length>0 && <Link className="btn-outline" href={listUrl(filter,page+1)}>Next page</Link>}
        <Link className="btn-outline" href="/admin/invoices">Open all invoices</Link>
      </div>
    </>}
  </div>;
}
