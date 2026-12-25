import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";

const origin = "https://galvestonvirtualoffices.com";
const source = (path) => readFileSync(path, "utf8");
function evaluate(code, bindings = {}) {
  const { outputText } = ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const exports = {};
  new Function("exports", ...Object.keys(bindings), outputText)(exports, ...Object.values(bindings));
  return exports;
}
function metadata(path, extra = {}) {
  const file = ts.createSourceFile(path, source(path), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const declaration = file.statements.find(s => (ts.isVariableStatement(s) && s.declarationList.declarations.some(d => d.name.getText(file) === "metadata")) || (ts.isFunctionDeclaration(s) && s.name?.text === "generateMetadata"));
  assert.ok(declaration, path);
  const helper = "src/lib/public-page-metadata.ts";
  const bindings = existsSync(helper) ? evaluate(source(helper)) : {};
  return evaluate(declaration.getText(file), { SITE_URL: origin, ...bindings, ...extra });
}
function verify(route, m) {
  assert.equal(new URL(m.alternates?.canonical ?? "/", origin).href, origin + route, route + " canonical");
  assert.equal(m.openGraph?.url, origin + route, route + " Open Graph URL");
  assert.ok(m.title && m.description, route + " unique page metadata");
  assert.equal(m.openGraph.title, m.title + " · Galveston Virtual Offices", route + " matching Open Graph title");
  assert.equal(m.openGraph.description, m.description, route + " matching Open Graph description");
}
for (const route of ["/mailboxes", "/pricing", "/faq", "/offices", "/contact", "/why-us", "/ai-assistant", "/ai-studio", "/industries"]) {
  test(route + " has explicit page-specific canonical and social preview", () => verify(route, metadata("src/app" + route + "/page.tsx").metadata));
}
const { INDUSTRIES, getIndustry } = evaluate(source("src/lib/industries.ts"));
for (const i of INDUSTRIES) {
  test("/industries/" + i.slug + " has self canonical and social preview", async () => {
    const m = await metadata("src/app/industries/[slug]/page.tsx", { getIndustry }).generateMetadata({ params: Promise.resolve({ slug: i.slug }) });
    verify("/industries/" + i.slug, m);
  });
}
const { LOCATIONS, getLocation } = evaluate(source("src/lib/locations.ts"));
for (const l of LOCATIONS) {
  test("/locations/" + l.slug + " keeps canonical and gets social preview", async () => {
    const m = await metadata("src/app/locations/[city]/page.tsx", { getLocation }).generateMetadata({ params: Promise.resolve({ city: l.slug }) });
    verify("/locations/" + l.slug, m);
  });
}
test("root layout does not set canonical for unrelated or private pages", () => assert.doesNotMatch(source("src/app/layout.tsx"), /alternates:\s*\{\s*canonical:/));
test("unknown industry and location never acquire a public canonical", async () => {
  for (const [file, bindings, params] of [["src/app/industries/[slug]/page.tsx", { getIndustry }, { slug: "not-real" }], ["src/app/locations/[city]/page.tsx", { getLocation }, { city: "not-real" }]]) {
    const m = await metadata(file, bindings).generateMetadata({ params: Promise.resolve(params) });
    assert.equal(m.alternates?.canonical, undefined);
    assert.equal(m.openGraph?.url, undefined);
  }
});
test("homepage alone retains the homepage canonical", () => {
  assert.equal(metadata("src/app/page.tsx").metadata.alternates.canonical, "/");
});
