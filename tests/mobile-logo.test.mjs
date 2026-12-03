import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const navigation = readFileSync(
  new URL("../src/components/site-nav.tsx", import.meta.url),
  "utf8",
);

test("header enlarges the mark while keeping the mobile business name visible", () => {
  assert.match(navigation, /h-12 w-12[^\n]*sm:h-16 sm:w-16/);
  assert.match(navigation, /GalvestonVirtual<br className="sm:hidden" \/>Offices\.com/);
});
