# GVO sandbox PayPal checkout

Draft/staging only. No live PayPal API endpoint, real-charge path, public listing publication, or replacement of existing Stripe/business-check flows is enabled here. Keep the feature off until the verified GVO sandbox and test merchant are configured. Use Monica's existing PayPal Business account to administer the app; verify the merchant identity rather than copying keys from another business. Never put a secret in Git or chat.

| Flow | Sandbox behavior | Production prerequisite |
| --- | --- | --- |
| Fixed-scope technology offers | Resolve the active catalog amount on the server; record authenticated PayPal capture evidence | Confirm GVO merchant, non-duplicating staff fulfillment/receipt workflow, and staging end-to-end |
| Quote-first technology, office and mailbox | An authenticated invoice owner may test an explicitly staff-approved matching invoice; raw check balances are not eligible | Real approval + fulfillment rules per product, check/PayPal race and reconciliation policy, and mailbox identity verification |
| Housing directory membership | Bind existing authenticated host and approved plan; a signed sale event and matched provider transaction can record test evidence, never public publication | Deploy separately reviewed housing migration, verified plan terms, paid-period lifecycle/reversal tests, and production enablement approval |

## Dedicated GVO staging configuration
- `GVO_PAYPAL_SANDBOX_ENABLED=true`
- `GVO_PAYPAL_SANDBOX_ORIGIN=https://<actual GVO staging host>` (not a live GVO hostname)
- `GVO_PAYPAL_SANDBOX_SUPABASE_URL` must exactly match the staging `NEXT_PUBLIC_SUPABASE_URL`. Never use the actual production database or CFG databases. Keep the staging service-role key server-side with `SUPABASE_SERVICE_ROLE_KEY`.
- Server secrets: `GVO_PAYPAL_SANDBOX_CLIENT_ID`, `GVO_PAYPAL_SANDBOX_CLIENT_SECRET`, `GVO_PAYPAL_SANDBOX_MERCHANT_ID`, `GVO_PAYPAL_SANDBOX_WEBHOOK_ID`.
- Optional server-managed approved sandbox plans: `GVO_PAYPAL_SANDBOX_MONTHLY_PLAN_ID` and `GVO_PAYPAL_SANDBOX_ANNUAL_PLAN_ID`; the app rechecks plan, approved fee, currency and interval. No trial, taxes or setup fee is inferred.
- Optional `GVO_PAYPAL_SANDBOX_INVOICES_ENABLED=true` only after testing the sandbox staff-only invoice approval row. This patch does not add a staff approval UI; do not insert real invoices or invent approved rates.
- Register `/api/paypal/webhook` on the actual staging host. Test signed `PAYMENT.CAPTURE.COMPLETED`, `PAYMENT.SALE.COMPLETED`, and subscription suspended, cancelled and expired events. An activation event by itself is not payment evidence. Refunds/disputes are not auto-reconciled by this patch and must be resolved before live release.

Run `node --disable-warning=ExperimentalWarning --test tests/paypal-checkout.test.mjs` (Node 22+ type stripping) and Next build. Apply migrations only to the verified isolated staging project. Create synthetic customer and seller data. Check duplicate/replayed events, payment mismatch, denied payment, approval without capture, cross-account invoice checks, and housing membership gate. Inspect the sandbox ledger and host status rather than interpreting a browser redirect as success. The new ledger is staff-visible via the database only until a separate operational view and fulfillment workflow are reviewed. No deployment or credentials are included in this PR.

API references: [PayPal Orders](https://developer.paypal.com/docs/api/orders/v2/), [Subscriptions](https://developer.paypal.com/docs/api/subscriptions/v1/), [Webhook verification](https://developer.paypal.com/docs/api/webhooks/v1/#verify-webhook-signature_post).
