import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const navigation = readFileSync(
  new URL("../src/components/site-nav.tsx", import.meta.url),
  "utf8",
);

test("header enlarges the mark while keeping the mobile business name visible", () => {
  assert.match(navigation, /h-\[108px\] w-\[108px\][^\n]*sm:h-\[132px\] sm:w-\[132px\]/);
  assert.match(navigation, /sizes="\(min-width: 640px\) 132px, 108px"/);
  assert.match(navigation, /GalvestonVirtual<br className="sm:hidden" \/>Offices\.com/);
});
