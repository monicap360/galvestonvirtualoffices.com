# AI Studio production readiness

Current public AI Studio cards call a sample chat, not a customer instance. Keep demo data separate from real customer data. Do not promote a plan as working until a signed-up customer can complete setup and produce the result advertised.

## Activation stages

1. The existing signup creates a customer with the appropriate account membership; do not let a browser-chosen tenant ID set membership. Existing users may keep their account. A business workspace must be owned by that business, including customers inside a shared Galveston location.
2. The order records the selected tenant-scoped plan and the receiving customer. Payment and setup are two independent outcomes. Keep an unpaid, failed-invoice, cancelled or unverified order closed to real usage.
3. After verified payment, provision one durable workspace per business and plan. Store settings, connectors, conversation records, and activity by workspace; authorize both member and owning workspace for every run or write. Connector credentials belong to exactly one business and stay server-side.
4. Show the signed-in customer setup status, connection actions, and a test-run receipt. Mark the plan available only after the relevant connection and the first end-to-end result pass. Mark reconnect states distinctly.

## Rollout gates

- Baseline access: inventory the live GVO policies and grants, review existing roles against an authorized roster, enforce protected profile tenant/role fields and staff-only payment transitions at the database, and remove unsigned tenant selection at signup. Review all privileged jobs before enabling paid usage. Database owner needs to grant access to the GVO staging environment; never use the CFG database for this rollout.
- Website assistant: configure business facts, embed it on an approved domain, ask a real-business question, request a callback and show the lead in that business's inbox. Verify no fabricated facts, nothing goes to the other business, and the publisher can disable it.
- Phone and front desks: connect each business's own number and routing; verify a test call, greeting, safe fallback and correct log. Menu/order and dental/legal workflows require separate consent, data-handling review and business-specific integrations. Never claim appointments or orders were created unless the system returns confirmation.
- Email appointment setter / schedule filler: connect the customer's mailbox and calendar, check availability, require the tenant's communication and booking rules, then verify one authorized test appointment and invitation. Revoke access and confirm operations stop.
- Airbnb/reservations: use an approved integration or human-reviewed workflow. Verify availability, approved quote, and confirmation without inventing property, inventory, or rate data.
- Marketing: connect the correct business profile, produce a reviewable draft first, then verify the authorized publish path and receipt before enabling it.
- All lanes: test two isolated businesses and two members in each, no shared credentials/data, no inactive subscriptions, no duplicate side effects, successful reconnect/revoke, budget limits, and an owner-visible receipt.

This patch only prevents signup/payment from being represented as agent activation and scopes service selection. It does not install connectors or make any agent live. No production migration or deployment is implied.
