import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

function check(source,page){
  const groups=[...source.matchAll(/^\s*slug: "([^"]+)",[\s\S]*?^\s*agentSlugs: \[([^\]]+)\],/gm)];
  const retired=new Set(["ai-receptionist","ai-speed-to-lead","ai-review-manager","ai-social-manager","ai-content-seo","ai-knowledge","ai-full-employee"]);
  const expected={"dental":"ai-dental-front-desk","hair-salons":"ai-phone-attendant","home-services":"ai-phone-attendant","airbnb-hosts":"ai-airbnb-reservations","law-firms":"ai-legal-intake","med-spas":"ai-phone-attendant"};
  const errors=[];
  for (const [industry, primary] of Object.entries(expected)) {
    const raw=groups.find(([,slug])=>slug===industry)?.[2];
    const slugs=raw?[...raw.matchAll(/"([^"]+)"/g)].map(([,slug])=>slug):[];
    if(slugs[0]!==primary) errors.push(`${industry}: expected first agent ${primary}, found ${slugs[0]??"none"}`);
    if(slugs.some(s=>retired.has(s))) errors.push(`${industry}: recommends retired agent`);
  }
  const unavailable=page.split("agents.length === 0 ? (")[1]?.split(") : (")[0]??"";
  if(!/href="\/contact"/.test(unavailable)) errors.push("Empty recommended plans must offer a contact link");
  if(/migration|supabase/i.test(unavailable)) errors.push("Empty recommended plans expose internal setup instructions");
  return errors;
}

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("industry plans map to active catalog products and the empty state guides customers", () => {
  const errors = check(read("src/lib/industries.ts"), read("src/app/industries/[slug]/page.tsx"));
  assert.deepEqual(errors, []);
});
