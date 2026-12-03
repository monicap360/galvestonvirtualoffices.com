# Website form and account verification

Apply this checklist to any website that collects inquiries, takes service
requests, or creates customer accounts. Nova owns release verification, Kai
owns the form and delivery wiring, Juno owns regression tests, and Elaria
tracks customer impact and assigns recovery work. Agree on one release owner
before publishing.

1. Inventory every public form. Record the page and button, the business that
   owns it, the save destination, the staff mailbox, and what the customer
   receives. Record whether the flow is an inquiry, creates an account, or
   activates an existing account. Keep businesses and tenants separate.
2. Submit synthetic data in staging. Confirm a single matching record appears
   in the correct staff queue. Repeat the request to check duplicate handling.
   Force a failed save and confirm the page offers a retry without claiming
   success or triggering mail.
3. Verify both email paths. A customer receipt goes to the submitted address.
   A staff alert goes to the business's configured inbox. Use approved test
   inboxes, record provider acceptance and actual receipt separately, and test
   missing credentials and a provider rejection. Keep a saved inquiry visible
   to staff even when email fails. Never copy credentials or customer data
   into a ticket or run log.
4. For account flows, verify the signup email goes to the entered address, the
   confirmation link opens the intended domain, and the test user can sign in
   and see only their own account. Verify an expired or used link gets a clear
   recovery path. An inquiry confirmation email is never a login credential.
5. Record the tested commit, URL, UTC timestamp, staff queue result, and both
   inbox results. After release, repeat the agreed production smoke test once.
   If any part is blocked, name that part and its owner.

## Galveston Virtual Offices

- **Contact** saves to **Admin → Messages**. The receipt goes to the submitted
  email and the staff alert goes to the current tenant's `support_email`.
  The Galveston seed value is `hello@galvestonvirtualoffices.com`. Verify the
  live tenant value and that staff can access that inbox.
- **Create an account** uses Supabase Auth for identity confirmation. Verify
  the production Site URL, redirect allowlist, confirmation template, and SMTP.
- **Contact email delivery** uses the existing Resend configuration.
  Verify `RESEND_API_KEY` and the approved `EMAIL_FROM` sender in the host
  environment. Record only presence and delivery evidence.
- **Regression check**
  `node --experimental-strip-types --test tests/contact-intake.test.mjs`.
