import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { compareLocales, flattenKeys, loadLocales } from "./check-locale-parity.mjs";

const fixture = (name) => fileURLToPath(new URL(`./example/${name}`, import.meta.url));

test("flattenKeys walks nested objects and treats arrays as leaves", () => {
  assert.deepEqual(flattenKeys({ a: { b: "x", c: ["y"] }, d: "z" }), ["a.b", "a.c", "d"]);
});

test("complete locales produce empty reports", () => {
  const reports = compareLocales(loadLocales(fixture("locales-ok")), "en");
  assert.deepEqual(reports, [
    { locale: "de", missing: [], extra: [] },
    { locale: "es", missing: [], extra: [] },
  ]);
});

test("a key added only to the base locale is reported for every other locale", () => {
  const reports = compareLocales(loadLocales(fixture("locales-broken")), "en");
  assert.deepEqual(reports, [
    { locale: "de", missing: [], extra: [] },
    { locale: "es", missing: ["profile.saveError"], extra: [] },
  ]);
});

test("a key that exists only in a translation is reported as extra", () => {
  const reports = compareLocales({ en: { a: "A" }, de: { a: "A", old: "X" } }, "en");
  assert.deepEqual(reports, [{ locale: "de", missing: [], extra: ["old"] }]);
});

test("empty nested objects are preserved as keys instead of silently vanishing", () => {
  const reports = compareLocales({ en: { section: {} }, de: {} }, "en");
  assert.deepEqual(reports, [{ locale: "de", missing: ["section"], extra: [] }]);
});
