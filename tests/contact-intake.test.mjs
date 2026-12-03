import assert from "node:assert/strict";
import test from "node:test";
import { processContact } from "../src/lib/contact-intake.ts";
import { sendTransactionalEmail } from "../src/lib/email.ts";

function form() {
  const data = new FormData();
  data.set("name", "  Test Customer  ");
  data.set("email", "customer@example.com");
  data.set("message", "Private test message");
  return data;
}

test("invalid input and a filled honeypot stop before a save or an email", async () => {
  const invalid = form();
  invalid.set("email", "bad@example.com\ncc:other@example.com");
  const bot = form();
  bot.set("website", "automated");
  for (const submission of [invalid, bot]) {
    assert.equal(await processContact(submission, null, assert.fail, assert.fail), "invalid");
  }
});

test("database errors and failures never trigger mail or a success outcome", async () => {
  const saves = [
    async () => ({ error: { code: "42501" } }),
    async () => { throw new Error("offline"); },
  ];
  for (const save of saves) {
    assert.equal(await processContact(form(), "office@example.com", save, assert.fail), "save-failed");
  }
});

test("a saved customer request has two separate recipients and no message content in mail", async () => {
  const outgoing = [];
  const result = await processContact(form(), "office@example.com", async (contact) => {
    assert.equal(contact.name, "Test Customer");
    assert.equal(contact.message, "Private test message");
    return { error: null };
  }, async (mail) => {
    outgoing.push(mail);
    return true;
  });
  assert.equal(result, "receipt-accepted");
  assert.deepEqual(outgoing.map(({ to }) => to).sort(), ["customer@example.com", "office@example.com"]);
  assert.ok(outgoing.every(({ text }) => !text.includes("Private test message")));
});

test("a customer mail failure leaves the saved inquiry and staff alert intact", async () => {
  const outgoing = [];
  const result = await processContact(form(), "office@example.com", async () => ({ error: null }), async ({ to }) => {
    outgoing.push(to);
    if (to === "customer@example.com") throw new Error("provider timeout");
    return true;
  });
  assert.equal(result, "saved");
  assert.deepEqual(outgoing, ["customer@example.com", "office@example.com"]);
});

test("provider rejection and missing credentials are not reported as accepted", async (t) => {
  const oldKey = process.env.RESEND_API_KEY;
  t.after(() => {
    if (oldKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = oldKey;
  });

  const message = { to: "customer@example.com", subject: "Receipt", text: "Received" };
  const lookup = t.mock.method(globalThis, "fetch", async () => new Response("", { status: 403 }));
  delete process.env.RESEND_API_KEY;
  assert.equal(await sendTransactionalEmail(message), false);
  assert.equal(lookup.mock.callCount(), 0);
  process.env.RESEND_API_KEY = "synthetic_test_key";
  assert.equal(await sendTransactionalEmail(message), false);
  lookup.mock.mockImplementation(async () => new Response("{}", { status: 200 }));
  assert.equal(await sendTransactionalEmail(message), true);
});
