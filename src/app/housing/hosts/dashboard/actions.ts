"use server";

import { notFound, redirect } from "next/navigation";
import { getProfile } from "@/lib/session";
import { getTenant } from "@/lib/tenant";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { housingDraftId, housingDraftInsert, housingDraftOwner, housingMarketEnabled, parseHousingDraft } from "@/lib/housing-marketplace";

const route = "/housing/hosts/dashboard";

export async function saveHousingDraft(form: FormData) {
  if (!housingMarketEnabled("drafts")) notFound();
  const [tenant, identity] = await Promise.all([getTenant(), getProfile()]);
  const session = { tenant, ...identity };
  if (!session.user) redirect(`/login?next=${encodeURIComponent(route)}`);
  const owner = housingDraftOwner(session);
  if (!owner) notFound();

  const rawId = form.get("draftId");
  const id = housingDraftId(rawId);
  const fields = parseHousingDraft(form);
  if (!fields || (rawId !== null && !id)) redirect(`${route}?status=invalid`);

  let saved = false;
  try {
    if (id) {
      // Authenticated client and DB policy both restrict writes to the owner's own draft.
      const client = await createClient();
      const { data, error } = await client.from("housing_listings").update(fields)
        .eq("id", id).eq("tenant_id", owner.tenant_id).eq("owner_id", owner.owner_id)
        .eq("moderation_state", "draft").select("id").maybeSingle();
      saved = !error && Boolean(data?.id);
    } else {
      const newDraft = housingDraftInsert(session, fields, crypto.randomUUID());
      if (newDraft && process.env.SUPABASE_SERVICE_ROLE_KEY) {
        // This service-only insert accepts only the validated fields above. Ownership and
        // draft state come from the server; arbitrary IDs and moderation status are ignored.
        const { error } = await createAdminClient().from("housing_listings").insert(newDraft);
        saved = !error;
      }
    }
  } catch {
    // Keep the safe retry state, without dumping request details or PII into logs.
  }
  redirect(`${route}?status=${saved ? "saved" : "unavailable"}`);
}
