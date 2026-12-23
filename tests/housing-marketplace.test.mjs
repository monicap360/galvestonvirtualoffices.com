import assert from "node:assert/strict";
import test from "node:test";
import { housingMarketEnabled, parseHousingDraft, housingDraftInsert, housingDraftId } from "../src/lib/housing-marketplace.ts";

const session = {
  tenant: { id: "tenant", slug: "galveston" },
  user: { id: "owner" },
  profile: { id: "owner", tenant_id: "tenant" },
};
const example = {
  title: "Bay Cottage", description: "A furnished residence with a full kitchen.",
  city: "Galveston", region: "tx", bedrooms: "2", bathrooms: "1.5",
  maxGuests: "4", minimumNights: "30", authority: "yes",
};
function form(overrides = {}) {
  const data = new FormData();
  Object.entries({ ...example, ...overrides }).forEach(([key, value]) => data.set(key, value));
  return data;
}
test("draft and directory rollout are independently default off", () => {
  assert.equal(housingMarketEnabled("drafts", {}), false);
  assert.equal(housingMarketEnabled("directory", { GVO_HOUSING_DRAFTS_ENABLED: "true" }), false);
  assert.equal(housingMarketEnabled("drafts", { GVO_HOUSING_DRAFTS_ENABLED: "true" }), true);
  assert.equal(housingMarketEnabled("directory", { GVO_HOUSING_DIRECTORY_ENABLED: "1" }), false);
});
test("only authorized marketing fields survive input validation", () => {
  assert.deepEqual(parseHousingDraft(form({
    tenant_id: "other", owner_id: "other", moderation_state: "approved",
    monthly_rate_cents: "1", exact_address: "private",
  })), { title: example.title, description: example.description, city: example.city, region: "TX",
    bedrooms: 2, bathrooms: 1.5, max_guests: 4, minimum_nights: 30, allows_pets_by_approval: false });
  for (const invalid of [
    { authority: "" }, { minimumNights: "29" }, { bathrooms: "1.1" },
    { maxGuests: "0" }, { bedrooms: "2.5" }, { title: "XX" }, { city: "X" },
  ]) assert.equal(parseHousingDraft(form(invalid)), null);
});
test("insertion is bound to a verified GVO owner and always draft", () => {
  const fields = parseHousingDraft(form());
  const uuid = "01234567-89ab-4cde-8def-0123456789ab";
  assert.equal(housingDraftId(uuid), uuid);
  assert.equal(housingDraftId("../../wrong"), null);
  const draft = housingDraftInsert(session, fields, uuid);
  assert.equal(draft.owner_id, "owner");
  assert.equal(draft.tenant_id, "tenant");
  assert.equal(draft.moderation_state, "draft");
  assert.match(draft.slug, /^bay-cottage-[a-f0-9]{32}$/);
  assert.equal(housingDraftInsert({ ...session, tenant: { id: "another", slug: "galveston" } }, fields, uuid), null);
  assert.equal(housingDraftInsert({ ...session, user: { id: "other" } }, fields, uuid), null);
  assert.equal(housingDraftInsert({ ...session, tenant: { id: "tenant", slug: "other" } }, fields, uuid), null);
});