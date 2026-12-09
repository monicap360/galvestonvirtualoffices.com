export const mailboxPlans = {
  starter: "Mailbox Starter",
  "business-address": "Business Address + Registered Agent",
  pro: "Mailbox Pro",
} as const;
type Slug = keyof typeof mailboxPlans;

export function mailboxFilter(value: unknown): Slug | null {
  return typeof value === "string" && Object.hasOwn(mailboxPlans, value) ? value as Slug : null;
}
export function mailboxPage(value: unknown): number {
  return typeof value === "string" && /^\d{1,4}$/.test(value) ? Math.max(1, Number(value)) : 1;
}
export function selectMailboxPlans(plans: {id:string;name:string}[], filter: Slug): string[] {
  return plans.filter(plan=>plan.name.trim().toLowerCase()===mailboxPlans[filter].toLowerCase()).map(plan=>plan.id);
}
export function matchMailboxInvoices<T extends {related_id:string|null;user_id:string;related_type:string|null}>(
  requests: {id:string;user_id:string}[], newestFirst: T[],
): Map<string,T> {
  const customers = new Map(requests.map(row=>[row.id,row.user_id]));
  const matched = new Map<string,T>();
  for (const invoice of newestFirst) {
    const id = invoice.related_id;
    if (id && invoice.related_type==="subscription" && customers.get(id)===invoice.user_id && !matched.has(id)) {
      matched.set(id,invoice);
    }
  }
  return matched;
}
