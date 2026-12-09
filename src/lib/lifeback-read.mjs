import { createHmac, timingSafeEqual } from "node:crypto";

const PATH = "/api/internal/lifeback";
const VIEWS = new Set(["leads", "invoices", "payments", "quotes"]);
const MAX_ROWS = 25;
const MAX_AGE = 60;
const TENANT_SLUG = "galveston";
const TENANT_ID = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const SALT = /^\d{1,12}$/;
const MAC = /^[a-f\d]{64}$/;
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const reply = (status, body) => Response.json(body, { status, headers });
const fail = (status, code, error) => reply(status, { ok:false, code, error });

export async function handleLifeBackRead(request, { secret, tenantId, read, nowMs = Date.now() }) {
  const reqUrl = new URL(request.url);
  if (request.method !== "GET") return fail(405, "method", "Only read requests are supported.");
  const view = reqUrl.searchParams.get("view");
  if (reqUrl.pathname !== PATH || [...reqUrl.searchParams].length !== 1 || !VIEWS.has(view)) {
    return fail(400, "invalid_view", "Choose one supported LifeBack view.");
  }
  if (typeof secret !== "string" || Buffer.byteLength(secret) < 32 || !TENANT_ID.test(tenantId ?? "")) {
    return fail(503, "unavailable", "This source is not connected.");
  }
  const timestamp = request.headers.get("x-lifeback-timestamp") ?? "";
  const signature = request.headers.get("x-lifeback-signature") ?? "";
  if (!SALT.test(timestamp) || String(Number(timestamp)) !== timestamp || !MAC.test(signature)
      || Math.abs(Math.floor(nowMs / 1000) - Number(timestamp)) > MAX_AGE) {
    return fail(401, "unauthorized", "Source request not authorized.");
  }
  const expected = createHmac("sha256",secret).update(["GET",PATH,view,timestamp].join("\n")).digest();
  if (!timingSafeEqual(expected,Buffer.from(signature,"hex"))) {
    return fail(401, "unauthorized", "Source request not authorized.");
  }
  try {
    const rows = await read(view,tenantId);
    if (!Array.isArray(rows)) throw new Error("Invalid source response");
    return reply(200,{ok:true,business:"gvo",view,rows:rows.slice(0,MAX_ROWS)});
  } catch {
    return fail(503,"unavailable","Galveston Virtual Offices records could not be read.");
  }
}

async function result(query) {
  const { data, error } = await query;
  if (error) throw new Error("Source query did not complete");
  return data;
}

function recent(query, field) {
  return query.order(field,{ascending:false}).order("id",{ascending:false}).limit(MAX_ROWS);
}

async function scopedRows(query,tenantId) {
  const rows = await result(query);
  if (!Array.isArray(rows)) throw new Error("Invalid business records");
  return rows.filter(row => row?.tenant_id === tenantId).slice(0,MAX_ROWS);
}

function clean(value, limit = 130) {
  return typeof value === "string" ? value.trim().slice(0,limit) : "";
}

function iso(value) {
  const millis = typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isNaN(millis) ? null : new Date(millis).toISOString();
}

const optional = (key,value) => value == null || value === "" ? {} : {[key]:value};
const dollars = (amount) => Number.isSafeInteger(amount) && amount >= 0 ? amount / 100 : undefined;
const rowId = (row) => clean(row.id, 80);

async function lookup(db,tenantId,table,columns,column,ids) {
  const values = [...new Set(ids.filter(Boolean))];
  if (!values.length) return new Map();
  const rows = await scopedRows(db.from(table).select(columns).eq("tenant_id",tenantId).in(column,values).limit(MAX_ROWS),tenantId);
  return new Map(rows.map(row => [row.id,row]));
}

async function customers(db,tenantId,rows) {
  return lookup(db,tenantId,"profiles","id,tenant_id,full_name","id",rows.map(row => row.user_id));
}

export async function readGvoRows(db,view,tenantId) {
  if (!VIEWS.has(view) || !TENANT_ID.test(tenantId ?? "")) throw new Error("Source scope not valid");
  // This is a server-pinned tenant, not inferred from headers, URL, or defaults.
  const tenant = await result(db.from("tenants").select("id,slug,active")
    .eq("id",tenantId).eq("slug",TENANT_SLUG).eq("active",true).maybeSingle());
  if (!tenant || tenant.id !== tenantId || tenant.slug !== TENANT_SLUG || tenant.active !== true) {
    throw new Error("Pinned source tenant is not active");
  }
  const customer = (names,row) => optional("customer",clean(names.get(row.user_id)?.full_name));
  const scoped = (table,fields) => db.from(table).select(fields).eq("tenant_id",tenantId);
  if (view === "leads") {
    const pending = scoped("mailbox_subscriptions","id,tenant_id,user_id,plan_id,status,created_at").eq("status","pending");
    const rows = await scopedRows(recent(pending,"created_at"),tenantId);
    const [names,plans] = await Promise.all([
      customers(db,tenantId,rows),
      lookup(db,tenantId,"mailbox_plans","id,tenant_id,name","id",rows.map(row=>row.plan_id)),
    ]);
    return rows.filter(row=>rowId(row) && row.status === "pending").map(row=>({
      id:rowId(row),label:clean(plans.get(row.plan_id)?.name) || "Mailbox request",
      ...customer(names,row),status:row.status,at:iso(row.created_at),
    }));
  }
  if (view === "quotes") {
    const priced = scoped("service_orders","id,tenant_id,user_id,service_id,status,quoted_price_cents,created_at")
      .not("quoted_price_cents","is",null);
    const rows = await scopedRows(recent(priced,"created_at"),tenantId);
    const [names,services] = await Promise.all([
      customers(db,tenantId,rows),
      lookup(db,tenantId,"services","id,tenant_id,name","id",rows.map(row=>row.service_id)),
    ]);
    return rows.filter(row=>rowId(row) && dollars(row.quoted_price_cents) !== undefined).map(row=>({
      id:rowId(row),label:clean(services.get(row.service_id)?.name) || "Service quote",
      ...customer(names,row),status:clean(row.status,45),at:iso(row.created_at),amount:dollars(row.quoted_price_cents),
    }));
  }
  let query = scoped("invoices","id,tenant_id,user_id,reference,description,amount_cents,currency,status,payment_method,created_at,paid_at");
  const payment = view === "payments";
  if (payment) query = query.eq("status","paid").not("paid_at","is",null);
  const rows = await scopedRows(recent(query,payment?"paid_at":"created_at"),tenantId);
  const names = await customers(db,tenantId,rows);
  return rows.filter(row=>rowId(row) && (!payment || (row.status === "paid" && iso(row.paid_at)))).map(row=>{
    const amount = row.currency === "usd" ? dollars(row.amount_cents) : undefined;
    const hasRecordedPaid = row.status === "paid" && Boolean(iso(row.paid_at));
    return {
      id:rowId(row),label:[clean(row.reference,35),clean(row.description,100)].filter(Boolean).join(" · ") || "Invoice",
      ...customer(names,row),status:clean(row.status,45),at:iso(payment?row.paid_at:row.created_at),
      ...optional("amount",amount),
      ...optional("balance",amount === undefined ? undefined : row.status === "awaiting_payment" ? amount : hasRecordedPaid ? 0 : undefined),
      ...optional("paid",hasRecordedPaid ? amount : undefined),
      ...optional("method",clean(row.payment_method,30)),
    };
  });
}
