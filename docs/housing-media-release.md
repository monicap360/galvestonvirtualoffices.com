# GVO housing photo and membership release contract

Stacked on the housing data foundation, PR #36; migration version 0017 follows the separate PayPal version 0016. Never run on CFG production or CFG-Staging. These files do not deploy the app, apply a hosted migration, enable live payments, or create a GVO project.

## Private photo pipeline

1. Authenticated owner uploads in a feature-gated form. Server gets owner from a verified session, tenant from trusted domain routing, and matches the owner to the draft listing. Throttle by account/listing/IP and call `issue_housing_media_slot(tenant, listing, owner, extension, alt_text)` with the service role. Only jpg/png/webp slots: immutable key, 15-minute expiry, 15 active/uploaded photos per listing. Do not roll expired keys forward or make client-upload buckets public.
2. Use the owner's Auth token to upload the exact returned `object_path` to `housing-originals` with standard non-upsert upload. This private bucket caps originals at 10 MiB. SQL allows no direct client reads, lists or signed downloads, including for the uploader. Avoid automatic fallbacks to upsert, resumable uploads, or direct SQL inserts. The test models SQL policies; actual gateway upload is a staging gate.
3. In processing, use a trusted server to read the private original, validate magic, decode within pixel/resource limits, re-encode a static WebP, discard EXIF/GPS and reject unsafe/disallowed content. Review photo and alt text for identifying or private data before approval. Keep both buckets private. Write the sanitized object once using the Storage API, not direct writes to the `storage.objects` table, at `<tenant>/<listing>/<media-id>.webp` in `housing-display` (max 4 MiB). Privileged review calls `approve_housing_media(tenant, listing, media_id)` only after sanitization and listing review. It registers file metadata and refreshes public eligibility; it does not inspect file bytes.
4. Public `/housing-media/<media-id>.webp` route: validate the UUID, derive tenant from canonical domain, call `resolve_housing_public_media(tenant, media_id)` via server credentials, and 404 if absent. That RPC only returns a sanitized object path for a currently approved, live/paid public projection. Stream from private `housing-display` with WebP content type, nosniff and no-store. Never return bucket URLs, raw keys, or long-lived cached/signed responses. This migration does not implement the proxy or processing software.
5. Owner-private preview is optional and separate: authenticate, check exact owner/listing/tenant, serve only the sanitized preview through a protected no-store route. No raw owner download endpoint is supplied. Clean obsolete uploads and expired slots through governed background review after staging; this migration does not delete files.

## Membership provisioner

Populate `housing_membership_catalog` only after owner approves a real plan (no prices seeded), bound to tenant, environment and month/year interval. Add the verified provider plan ID, gross cents and USD, with inactive default until verified. Treat opaque plan ID as trusted configuration, not a browser parameter.

`provision_housing_membership(tenant, listing, verified_owner, interval, provider_mode)` is service-role only. Host may choose interval; server must set identifier/tenant from verified session and routing and mode from environment configuration. It locks the listing, enforces ownership and active tenant, reads approved catalog configuration and either returns the same matching membership ID or fails closed on conflicting state/price. It never charges, publishes, or activates a membership. After provisioning, check merchant-owned plan and server-verified event as documented in PR #36. Use only sandbox when validating.

## Release gates

- Import no real customer files into testing. Use synthetic photos.
- Apply 0015, 0016 and 0017 on the verified isolated GVO project only. Confirm actual Storage roles, existing bucket names and policy composition.
- Verify standard browser upload, refusal of alternate paths, unauthenticated/private URL refusal, maximum size, MIME spoofing and malformed-image rejection in the image worker. Verify preview/publish separately, sanitized photo update, revocation and public proxy latency.
- Test paid simulation without public publication; deploy live only after approved pricing, verified merchant credentials and a production review. Preserve existing contact inquiry routes without claiming checkout/instant booking.
