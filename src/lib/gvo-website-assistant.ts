import { createClient } from "@/lib/supabase/server";

export const PILOT_ORDER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PILOT_ACTIONS = ["status", "activate", "approve_faq", "ask", "callback"] as const;
type PilotAction = (typeof PILOT_ACTIONS)[number];
type PilotStatus = "unavailable" | "setup" | "ready" | "faq_saved" | "saved";
export type PilotReceipt = { status: PilotStatus; receipt?: string };

export function getPilotAction(value: unknown): PilotAction | null {
  return typeof value === "string" && PILOT_ACTIONS.includes(value as PilotAction)
    ? value as PilotAction : null;
}

export async function runWebsiteAssistant(
  orderId: string,
  action: PilotAction,
  fields: { question?: string; answer?: string; key?: string; email?: string; consent?: boolean } = {},
): Promise<PilotReceipt | null> {
  if (!PILOT_ORDER_ID.test(orderId)) return null;
  const { question, answer, key, email, consent } = fields;
  if ((question?.length ?? 0) > 240 || (answer?.length ?? 0) > 1200 || (email?.length ?? 0) > 254) return null;
  if ((action === "ask" || action === "callback") && (!key || !PILOT_ORDER_ID.test(key))) return null;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("gvo_website_assistant", {
      p_order_id: orderId, p_action: action, p_prompt: question ?? null,
      p_answer: answer || null, p_request_key: key || null, p_email: email || null,
      p_allow_callback: consent === true,
    });
    if (error || !data || typeof data.status !== "string" ||
      !["unavailable", "setup", "ready", "faq_saved", "saved"].includes(data.status)) return null;
    if (data.status === "saved") {
      if (typeof data.receipt !== "string" || !PILOT_ORDER_ID.test(data.receipt)) return null;
      return { status: "saved", receipt: data.receipt };
    }
    return { status: data.status as PilotStatus };
  } catch {
    return null;
  }
}
