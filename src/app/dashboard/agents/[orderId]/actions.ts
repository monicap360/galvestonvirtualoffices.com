"use server";

import { redirect } from "next/navigation";
import { requireProfile } from "@/lib/session";
import { getPilotAction, PILOT_ORDER_ID, runWebsiteAssistant } from "@/lib/gvo-website-assistant";

export async function submitWebsiteAssistant(orderId: string, form: FormData) {
  if (!PILOT_ORDER_ID.test(orderId)) redirect("/dashboard/orders");
  const path = "/dashboard/agents/" + orderId;
  await requireProfile(path);
  const action = getPilotAction(form.get("action"));
  if (!action || action === "status") redirect(path + "?notice=failed");
  const field = (name: string) => String(form.get(name) ?? "").trim();
  const result = await runWebsiteAssistant(orderId, action, {
    question: field("question"), answer: field("answer"),
    key: field("key"), email: field("email"), consent: form.get("consent") === "on",
  });
  if (!result || result.status === "unavailable") redirect(path + "?notice=failed");
  if (result.status === "saved" && result.receipt) redirect(path + "?receipt=" + result.receipt);
  redirect(path);
}
