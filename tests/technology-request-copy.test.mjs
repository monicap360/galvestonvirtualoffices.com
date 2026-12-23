import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("technology storefront never promises an instant booking or implies card checkout is active", () => {
  const index = read("src/app/services/technology/page.tsx");
  const pricing = read("src/app/pricing/page.tsx");
  const home = read("src/app/page.tsx");
  assert.match(index, /Request a \$99 consultation/);
  assert.match(index, /View service/);
  assert.doesNotMatch(index, /Book a \$99 consultation|View & book/);
  assert.doesNotMatch(pricing, /Separate checkout for eligible fixed-scope services/);
  assert.doesNotMatch(home, /Book private training/);
});

test("checkout-off details and request confirmation distinguish a request from an appointment or payment", () => {
  const detail = read("src/app/services/technology/[slug]/page.tsx");
  const contact = read("src/app/contact/page.tsx");
  const actions = read("src/app/orders/actions.ts").split("export async function submitContact")[1];
  assert.match(detail, /No payment is collected here and your appointment is not confirmed until we reply/);
  assert.match(detail, /const canSellDirect = tenant\?\.slug === "galveston" && offer\.purchase === "fixed"/);
  assert.match(detail, /const key = canSellDirect && allowedTechnologyOrigin\(origin\) \? checkoutPublishableKey\(\) : null/);
  assert.match(detail, /const paypalAvailable = canSellDirect && paypalCheckoutAvailable\(host\)/);
  assert.match(detail, /\{key \|\| paypalAvailable \? <div>[\s\S]*?<Checkout[\s\S]*?<\/div> : <section/);
  assert.match(detail, /offer\.purchase === "quote" \? "Request a quote" : "Request an appointment"/);
  assert.match(contact, /name="technology" value=\{selectedTech.slug\}/);
  assert.match(contact, /Your technology service request was received/);
  assert.match(contact, /No appointment was booked or payment collected/);
  assert.match(contact, /Your request was saved\. The confirmation email was unavailable/);
  assert.match(actions, /findTechnologyOffer\(technology\)/);
  assert.match(actions, /params.set\("technology", offer.slug\)/);
});
