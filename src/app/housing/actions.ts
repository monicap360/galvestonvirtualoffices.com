"use server";

import { redirect } from "next/navigation";
import { processContact } from "@/lib/contact-intake";
import { sendTransactionalEmail } from "@/lib/email";
import { housingContact, housingRequestNonce, housingResidence, saveHousingContact, type HousingInquiry } from "@/lib/housing-intake";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getTenant } from "@/lib/tenant";

async function saveHousing(kind: HousingInquiry, form: FormData) {
  const path = kind === "stay" ? "/housing/inquiry" : "/housing/hosts";
  const params = new URLSearchParams();
  const residence = kind === "stay" ? housingResidence(form.get("residence")) : undefined;
  if (residence) params.set("residence", residence);
  const nonce = housingRequestNonce(form.get("requestNonce"));
  const data = housingContact(kind, form);
  if (!nonce || !data) {
    if (nonce) params.set("request", nonce);
    params.set("error", "invalid");
    redirect(`${path}?${params}#inquiry`);
  }
  let result: Awaited<ReturnType<typeof processContact>> = "save-failed";
  try {
    const tenant = await getTenant();
    if (tenant?.slug === "galveston") {
      const db = await createClient();
      result = await processContact(
        data,
        tenant.support_email,
        contact => saveHousingContact(
          tenant.id, nonce, contact,
          row => db.from("contact_messages").insert(row),
          async (id, tenantId) => {
            if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
            const { data, error } = await createAdminClient().from("contact_messages")
              .select("id,tenant_id,name,email,phone,subject,message")
              .eq("id", id).eq("tenant_id", tenantId).maybeSingle();
            return error ? null : data;
          },
        ),
        sendTransactionalEmail,
      );
    }
  } catch {
    // Retain the retry state, without logging form data.
  }
  if (result === "invalid" || result === "save-failed") {
    params.set("error", result === "invalid" ? "invalid" : "save");
    params.set("request", nonce);
  } else params.set("sent", result === "receipt-accepted" ? "email" : result === "already-saved" ? "received" : "1");
  redirect(`${path}?${params}#inquiry`);
}

export async function requestHousingStay(form: FormData) {
  await saveHousing("stay", form);
}

export async function requestHousingHost(form: FormData) {
  await saveHousing("host", form);
}
