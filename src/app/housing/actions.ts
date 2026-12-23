"use server";

import { redirect } from "next/navigation";
import { processContact } from "@/lib/contact-intake";
import { sendTransactionalEmail } from "@/lib/email";
import { housingContact, housingResidence, type HousingInquiry } from "@/lib/housing-intake";
import { createClient } from "@/lib/supabase/server";
import { getTenant } from "@/lib/tenant";

async function saveHousing(kind: HousingInquiry, form: FormData) {
  const path = kind === "stay" ? "/housing/inquiry" : "/housing/hosts";
  const params = new URLSearchParams();
  const residence = kind === "stay" ? housingResidence(form.get("residence")) : undefined;
  if (residence) params.set("residence", residence);
  const data = housingContact(kind, form);
  if (!data) {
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
        ({ phone, subject, ...contact }) => db.from("contact_messages").insert({
          ...contact,
          tenant_id: tenant.id,
          phone: phone || null,
          subject,
        }),
        sendTransactionalEmail,
      );
    }
  } catch {
    // Retain the retry state, without logging form data.
  }
  if (result === "invalid") params.set("error", "invalid");
  else if (result === "save-failed") params.set("error", "save");
  else params.set("sent", result === "receipt-accepted" ? "email" : "1");
  redirect(`${path}?${params}#inquiry`);
}

export async function requestHousingStay(form: FormData) {
  await saveHousing("stay", form);
}

export async function requestHousingHost(form: FormData) {
  await saveHousing("host", form);
}
