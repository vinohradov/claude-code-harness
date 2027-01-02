#!/usr/bin/env node
// Locale parity check: every key of the base locale must exist in every other locale.
// Usage: node check-locale-parity.mjs <locales-dir> [base-locale]
// Exit code 0 = all locales have the same keys, 1 = keys are missing or extra, 2 = bad input.
import { readdirSync, readFileSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { pathToFileURL } from "node:url";

/** Flattens {a: {b: "x"}} into ["a.b"]. Arrays and empty objects count as leaf values. */
export function flattenKeys(value, prefix = "") {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return prefix ? [prefix] : [];
  const entries = Object.entries(value);
  if (entries.length === 0) return prefix ? [prefix] : [];
  return entries.flatMap(([key, child]) =>
    flattenKeys(child, prefix ? `${prefix}.${key}` : key),
  );
}

/** Returns one report per non-base locale: keys it lacks and keys the base lacks. */
export function compareLocales(locales, baseName) {
  const base = new Set(flattenKeys(locales[baseName]));
  return Object.keys(locales)
    .filter((name) => name !== baseName)
    .sort()
    .map((name) => {
      const keys = new Set(flattenKeys(locales[name]));
      return {
        locale: name,
        missing: [...base].filter((key) => !keys.has(key)).sort(),
        extra: [...keys].filter((key) => !base.has(key)).sort(),
      };
    });
}

export function loadLocales(dir) {
  const locales = {};
  for (const file of readdirSync(dir)) {
    if (extname(file) !== ".json") continue;
    locales[basename(file, ".json")] = JSON.parse(readFileSync(join(dir, file), "utf8"));
  }
  return locales;
}

function main([dir, baseName = "en"]) {
  if (!dir) {
    console.error("Usage: node check-locale-parity.mjs <locales-dir> [base-locale]");
    return 2;
  }
  const locales = loadLocales(dir);
  if (!(baseName in locales)) {
    console.error(`Base locale "${baseName}.json" not found in ${dir}`);
    return 2;
  }
  const reports = compareLocales(locales, baseName);
  let failed = false;
  for (const { locale, missing, extra } of reports) {
    for (const key of missing) console.error(`${locale}: missing "${key}"`);
    for (const key of extra) console.error(`${locale}: "${key}" is not in ${baseName}`);
    if (missing.length || extra.length) failed = true;
  }
  if (failed) {
    console.error("\nLocale parity check failed: add the keys above, then push again.");
    return 1;
  }
  console.log(`Locale parity OK: ${reports.length + 1} locales, same keys as ${baseName}.`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(main(process.argv.slice(2)));
}
