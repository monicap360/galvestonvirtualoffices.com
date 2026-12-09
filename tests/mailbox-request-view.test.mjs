import { strict as assert } from "node:assert";
import { test } from "node:test";
import { mailboxFilter, mailboxPage, matchMailboxInvoices, selectMailboxPlans } from "../src/lib/mailbox-request-view.ts";
test("accepts only known plan slugs and valid bounded pages", () => {
  assert.equal(mailboxFilter("starter"),"starter");
  assert.equal(mailboxFilter(["starter","pro"]),null);
  assert.equal(mailboxFilter("other-tenant"),null);
  assert.equal(mailboxPage("3"),3);
  assert.equal(mailboxPage("0"),1);
  assert.equal(mailboxPage(["2","3"]),1);
  assert.equal(mailboxPage("500000"),1);
});
test("maps a plan to exact names regardless of case and cadence", () => {
  const plans=[{id:"monthly",name:"Mailbox Starter"},{id:"annual",name:" mailbox starter "},{id:"other",name:"Mailbox Starter Plus"}];
  assert.deepEqual(selectMailboxPlans(plans,"starter"),["monthly","annual"]);
});
test("never associates invoices from other customers or request types", () => {
  const result = matchMailboxInvoices([{id:"request",user_id:"customer"},{id:"without",user_id:"customer"}],[
    {related_id:"request",user_id:"other",related_type:"subscription",reference:"WRONG"},
    {related_id:"request",user_id:"customer",related_type:"booking",reference:"BOOKING"},
    {related_id:"request",user_id:"customer",related_type:"subscription",reference:"NEW"},
    {related_id:"request",user_id:"customer",related_type:"subscription",reference:"OLD"}
  ]);
  assert.equal(result.get("request")?.reference,"NEW");
  assert.equal(result.has("without"),false);
});
