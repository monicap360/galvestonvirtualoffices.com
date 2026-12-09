import "server-only";

import { handleLifeBackRead, readGvoRows } from "@/lib/lifeback-read.mjs";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handleLifeBackRead(request,{
    secret:process.env.LIFEBACK_READ_SECRET,
    tenantId:process.env.LIFEBACK_GVO_TENANT_ID,
    read:(view,tenantId)=>readGvoRows(createAdminClient(),view,tenantId),
  });
}
