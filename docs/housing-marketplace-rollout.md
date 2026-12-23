# Furnished housing marketplace (code only)

This integration stacks on the housing inquiries release and requires the GVO housing-marketplace schema in PR #36. It does not apply migrations, enable flags, collect payments, create provider subscriptions, approve images or publish properties. Normal inquiry routes keep working with both flags unset.

| Server flag | Path | Gate |
|---|---|---|
| GVO_HOUSING_DRAFTS_ENABLED=true | /housing/hosts/dashboard | Isolated GVO staging schema applied, existing Supabase SSR authentication and service role verified, owner/tenant and cross-user checks complete |
| GVO_HOUSING_DIRECTORY_ENABLED=true | /housing/directory | Same schema verified, public anonymous read policies checked with two tenants, published content and media approval/withdrawal flow validated |

Draft creation uses service-role insertion only after a verified GVO session, profile-to-user binding and profile-to-host-tenant check. Draft edits use the session client with matching ID, owner and tenant filters, plus RLS and draft status checks. Public reads always use the regular session or anonymous client, query the safe projection and limit results to the routed GVO tenant; no private media, pricing, owner or payment data is selected.

Before enabling anything: test both flags independently on staging, confirm a newly created draft cannot appear publicly, authenticate as a second owner and a second tenant, and check that approved published snapshots are visible only for the intended tenant. Configure any approved listing photos and payment/provider workflows separately; neither is included here.
