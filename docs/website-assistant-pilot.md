# GVO Website Assistant: private paid-order pilot

This pilot is a private, deterministic FAQ and callback workspace for an owner of an eligible Website Assistant Starter or Pro order. It is not the public AI Studio demo, a public website embed, an LLM chat service, a phone agent, a booking system, a message-sending service or a subscription-payment processor.

## Staging gate (do not use real clients or payment)

1. Run both database regression fixtures on fresh isolated databases (separate cluster or job for each):
   - `psql -X -v ON_ERROR_STOP=1 -f tests/db/customer-activation-permissions.test.sql`
   - `psql -X -v ON_ERROR_STOP=1 -f tests/db/website-assistant-pilot.test.sql`
2. In a dedicated GVO staging deployment with outbound delivery disabled, record the checked commit and apply the candidate migration. Never use CFG/production credentials. Verify staff can still record ordinary mailbox, booking and non-agent payments; adding no row does not mean something activated.
3. Create two fictional users at the same GVO public location and one at a different location through the existing verified signup flow, plus an authorized same-location staff account. Each same-location user requests the existing Website Assistant plan and sees their own check invoice. Verify unpaid orders cannot open a workspace. In staging only, use the existing staff payment action on both fictional exact invoices. The new proof must show the corresponding genuine, authenticated staff mark-paid transition. An old paid invoice, edited order status, unsupported product, wrong owner/amount/tenant, void or stale receipt does not authorize use.
4. As the first fictional customer, open Services → Private Website Assistant pilot. Approve a fictional FAQ and ask it through the UI. Verify the displayed answer and its saved receipt; ask an unknown question and verify it does not invent an answer. Save one synthetic callback with permission and match the same receipt in that customer's private inbox. Submit an identical retry for the same key and verify one receipt.
5. Repeat the purchase/setup and approved FAQ with a different answer for the second same-location fictional business. Verify each signed-in customer sees only their own settings, callbacks and receipts. Attempt to open the first customer's order URL while signed in as the second and as the different-location user; no workspace access or changes. Sign out and confirm login gating. Void the fictional invoice and confirm the business cannot run again.
6. Capture redacted test IDs and statuses, check that no provider sends/calls/bookings were attempted, and record any blocked steps before considering release. Use shared location listings only for catalog/UI; workspace membership is the exact authenticated owner on the order.

## Intentional limits

- Payment continues to use staff-verified check handling. The pilot requires a fresh verified payment proof, valid for 32 days, and the exact current plan price. It does not create recurring subscriptions, reconcile old payments, or change order status. Legacy paid rows do not count; their trusted reconfirmation and provider migration need a separate approved design. Never change a real payment state to manufacture a proof.
- It embeds no API credentials and cannot contact anyone. Callback means the contact's permission was affirmed and a record was saved to the private inbox, not that a callback occurred. There is no staff/business-membership invitation, public embedding, agent scheduling, or external connector. Test with fictional data first.
- Approved answers are exact matches ignoring case and repeated spaces. Missing facts escalate to optional approved internal callback capture, not guessed answers.
- This branch adds migration and authenticated pilot screens. It does not deploy to Hostinger, apply Supabase changes, or assert any customer agent is live.
