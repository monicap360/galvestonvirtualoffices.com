# AI Studio: tenant isolation and release gates

The site tenant identifies a location or storefront. It is not a customer's business. Two unrelated customers buying from the same site must never share a work queue, approved facts, conversation history, credentials, or run receipts.

## Every installed agent

- Authorize the signed-in person, the specific business workspace membership, and the installation or order on every operation. Derive site and workspace membership on the server; never trust a submitted ID, email domain, or signup profile field as authority.
- Keep billing evidence independent from installation. Confirm the paid invoice belongs to the same customer, site, order, plan, and expected amount. A paid invoice can unlock setup; it cannot enable a connector or mark an agent active. Require a matching end-to-end receipt and approved configuration revision before reporting verified activation.
- Keep draft, awaiting connection, testing, verified, paused, and reconnect-needed statuses distinct. Pausing, revoking, cancelling, or expiring must prevent new work. Route uncertain actions to the customer for review, and do not mark an external action complete without a provider receipt.
- Keep provider secrets server-side and scoped to one business and connection. Use separate sandbox business accounts and synthetic recipients during tests. Do not connect one internal agency account to act for unrelated customers.
- End-to-end release proof: two paying businesses on one site and an outsider on another site; test both legitimate flows, deny cross-business reads/writes by exact IDs, deny wrong invoice/order/owner and revoked access, prevent duplicates under retries, and verify the receipt from the owning customer dashboard. Also test unauthenticated and unaffiliated callers.

## Product-specific proof

| Product | Required connection and first passing end-to-end test |
| --- | --- |
| Website assistant pilot | Approved business answers only. An unknown question can create a consented callback in that business’s own inbox; verify its durable ID. Keep public embedding separate until domain authorization and abuse controls are verified. |
| Phone Line & Auto-Attendant | Business-owned test number and routing. An inbound test call gets the correct greeting and creates the owning business's message or routes as configured. |
| Appointment Setter (Email) | Approved mailbox and calendar. Test a scoped inbound message, draft reply, and owner-approved calendar action; verify the event and mailbox receipt. |
| Schedule Filler | Business calendar and approved contact source. Verify a real vacancy and one synthetic approved follow-up; block already-contacted or opted-out records. |
| Airbnb Reservation Manager | Authorized property channel and listing scopes. Validate a test calendar lookup and safe reply draft; no booking or price promise without a confirmed provider result. |
| Restaurant Host & To-Go | Restaurant-owned reservation/order account and approved menu. Verify one sandbox order, no duplicates, and the merchant receipt; don't take live payment during testing. |
| Tour & Excursion Seller | Authorized tour inventory and pricing connection. Check party/date availability and verify one sandbox reservation receipt with stable idempotency. |
| Legal Intake & Reception | Firm-owned intake and scheduling destination, permissions and sensitive-data review. Verify a synthetic intake arrives only at the correct firm; don't imply a conflict check completed unless verified. |
| Dental Front Desk | Practice-approved scheduling connection and sensitive-data review. Verify one synthetic booking, staff receipt, and cancellation isolation; no live patient data needed. |
| Marketing Manager | Business-owned channel/profile. Generate a reviewable draft, confirm the correct business target, and require explicit authorization plus a platform receipt for publishing. |
| Event Promoter | Business-owned event and approved channel. Verify a scoped event draft or synthetic RSVP end to end; an event draft is not a posted campaign or ticket sale. |

A working public card, a demo chat reply, an invoice, an admin status field, and a sandbox test receipt are each different results. Report their stages separately. Never advertise all agents as working based on one pilot.
