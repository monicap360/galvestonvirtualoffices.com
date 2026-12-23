# Furnished housing release notes

This first release provides the public directory, an upstairs property showcase, and separate guest and host inquiry forms. A listing inquiry does not create an account, start a membership, publish an advertisement, or collect funds. A guest inquiry does not hold dates, book a stay, or create an invoice. Real availability and quote pricing are confirmed by the staff team. Downstairs photography and occupancy remain unverified.

| Entry point | Tenant | Save destination | Contact notices |
|---|---|---|---|
| /housing/inquiry | Galveston | Existing contact_messages table, Admin → Messages | Existing customer email and tenant support inbox |
| /housing/hosts#inquiry | Galveston | Existing contact_messages table, Admin → Messages | Existing customer email and tenant support inbox |

The site does not publish owner names, exact property addresses, unapproved rates or referral sources.

## Release gate

- Run the housing data and contact regression tests, Next.js build, and mobile browser checks.
- Use the existing website form verification checklist. Run synthetic inquiries on the Galveston staging tenant. Confirm Admin → Messages receives only the intended rows, check retries, and verify both recipients using authorized test inboxes.
- If the save or email configuration is unavailable, do not claim end-to-end delivery works. The browser shows retry for save failures and reports a missing customer receipt separately.
- Paid membership, PayPal, and automated listing publication are excluded until merchant configuration, approvals, storage, authentication and publication checks are verified.
