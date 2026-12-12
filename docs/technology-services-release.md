# GVO technology service storefront and Stripe release

Owner-selected merchant: Stripe (cards first; PayPal not enabled here).
The catalog has 93 offerings (42 fixed-scope checkout, 51 quote-first). Existing
office, mailbox, AI Studio, service and check-invoice flows are not replaced.
Monthly support is manually renewed; no unexpected automatic billing.

## Release gates (complete in order)

1. Create or activate a dedicated Galveston Virtual Offices Stripe account using
   the owner's legal business details, verified bank account and identity.
   Never use Cruises From Galveston credentials. The owner completes any
   application and terms. Confirm processor approval, refund policy, and
   applicable sales tax treatment before accepting real customer payments.
2. Confirm the actual active GVO Hostinger container, source revision and
   Supabase project; the connected CFG and CFG-Staging projects are not the
   GVO datastore. Back up the GVO database and run the additive
   `supabase/migrations/0012_technology_orders.sql` in isolated GVO staging.
   Confirm authenticated staff can see only their tenant's orders, and that
   anonymous and ordinary customers cannot read or mutate any row.
3. Configure **test** Stripe credentials and a dedicated webhook on the staging
   server; use secret environment variables, not Git or customer chat:
   - `GVO_STRIPE_MODE=test`
   - `GVO_STRIPE_PUBLISHABLE_KEY=pk_test_…`
   - `GVO_STRIPE_SECRET_KEY=sk_test_…`
   - `GVO_STRIPE_WEBHOOK_SECRET=whsec_…`
   - `GVO_TECH_TEST_ORIGIN=https://<actual-GVO-staging-domain>`
   - `GVO_TECH_CHECKOUT_ENABLED=true`
   - Existing GVO `NEXT_PUBLIC_SUPABASE_URL`, anon key,
     `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY` and approved `EMAIL_FROM`.
   Webhook endpoint: `/api/technology/webhook`, subscribe to
   `checkout.session.completed` and `checkout.session.async_payment_succeeded`.
   The checkout is disabled by default and test keys cannot enable it on the
   public production domain. Do not expose secret keys in browser code or logs.
4. From staging, test $149 Dot, $99 device setup and $49 one-month support;
   submit only synthetic contact details and approved Stripe test cards. Test
   decline, cancel, retry, duplicate signed webhook, missing webhook secret,
   incorrect price, tenant mismatch, save failure, email-provider failure and
   reload after payment. Confirm exactly one paid order at Admin → Technology
   Orders; test customer and staff receipts separately and record delivery.
   Quote-first OpenClaw and custom software should link to Admin → Messages
   through the current contact intake. Confirm contact-form error handling.
   Never perform a real charge in a smoke test.
5. Verify the other public forms, account confirmation, cancellations and
   mailbox/office checkout still work under docs/website-form-verification.md.
   Use Nova as release owner; no simultaneous deployment by multiple agents.
6. Deploy reviewed commit to the identified Hostinger GVO application with
   `GVO_TECH_CHECKOUT_ENABLED=false`. Apply migration to the exact GVO
   database after staging passes. Confirm public homepage, navigation, catalog,
   item details, contact quote flow, and admin queue.
7. Only after Stripe account activation, tax/terms review and successful
   staging tests, set live mode plus matching live publishable/secret key and
   live webhook signing secret (same endpoint at
   https://galvestonvirtualoffices.com/api/technology/webhook). Set
   `GVO_TECH_CHECKOUT_ENABLED=true` and restart the correct GVO app.
   Confirm in browser that Stripe's secure card fields load and the server
   creates one pending order. Do not submit a real payment without approval.
   If any check fails, turn checkout off; the public catalog still takes inquiries.

## Staff workflow

Pending is not a sale. Only signed Stripe events that match the stored amount,
currency, session ID, offer, environment and tenant mark an order paid.
Repeated events do not duplicate payment rows. Paid orders require scheduling
and manual service delivery; receipt and staff-notice acceptance are shown on
Admin → Technology Orders. Email-provider acceptance is not proof of delivery.
Review pending/paid records against the GVO Stripe dashboard. Process refunds
only after owner approval using the correct Stripe merchant. If a receipt is
missing, use the stored reference to reconcile and contact the customer.
Complex offerings are not charged at their starting prices until the total
scope is agreed; staff can issue a separate merchant invoice on acceptance.

## Local regression

```sh
npx next typegen
npx tsc --noEmit
node --experimental-strip-types --test tests/technology-checkout.test.mjs scripts/tests/site-navigation.test.mjs tests/contact-intake.test.mjs
```
