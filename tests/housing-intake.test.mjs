import assert from "node:assert/strict";
import test from "node:test";
import { housingContact, housingNights } from "../src/lib/housing-intake.ts";

function guest(overrides = {}) {
  const form = new FormData();
  const values = { name:"Test Guest", email:"guest@example.com", residence:"cruisers-getaway",
    arrival:"2027-02-01", departure:"2027-03-03", guests:"4", pets:"none", ...overrides };
  for (const [key, value] of Object.entries(values)) form.set(key, value);
  return form;
}

test("counts nights on UTC dates and rejects rollover or malformed dates", () => {
  assert.equal(housingNights("2027-02-01","2027-03-03"), 30);
  assert.equal(housingNights("2027-02-29","2027-04-01"), null);
  assert.equal(housingNights("2027-4-01","2027-05-01"), null);
});

test("requires a known unit, a future 30-night window, and capacity", () => {
  for (const overrides of [
    {residence:"unknown"}, {departure:"2027-03-02"}, {arrival:"2026-12-01"},
    {guests:"5"}, {guests:"1.5"}, {guests:""}, {pets:"unknown"},
    {website:"spam"}, {arrival:"2027-03-04"}
  ]) assert.equal(housingContact("stay",guest(overrides),"2027-01-01"), null);
});

test("creates a tenant-review request with no price or confirmation", () => {
  const data = housingContact("stay",guest({pets:"approval",subject:"Override"}),"2027-01-01");
  assert.equal(data.get("subject"),"Furnished housing inquiry — Cruiser’s Getaway");
  assert.match(data.get("message"), /30 nights/);
  assert.match(data.get("message"), /Prior approval/);
  assert.doesNotMatch(data.get("message"), /reserved|paid|confirmed/i);
});

test("host inquiries distinguish website and directory and require authority", () => {
  const form = guest({ hostOption:"storefront", propertyName:"Example House", location:"Galveston, TX", units:"2" });
  assert.equal(housingContact("host",form,"2027-01-01"),null);
  form.set("authority","yes");
  assert.match(housingContact("host",form,"2027-01-01").get("message"),/Branded storefront/);
  form.set("hostOption","missing");
  assert.equal(housingContact("host",form,"2027-01-01"),null);
});