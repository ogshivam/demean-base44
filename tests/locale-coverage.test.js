import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const root = new URL("../src/", import.meta.url);
const english = JSON.parse(readFileSync(new URL("locales/en.json", root), "utf8"));

// A workstream that must not touch src/locales/*.json still needs to call
// t("newKey"): it parks the English text in docs/pending-keys-<name>.json
// instead, for a later pass to fold into en.json (and hi.json/mr.json) in
// one place. Those keys are accounted for, just not yet merged.
const docsRoot = new URL("../docs/", import.meta.url);
const pendingKeys = new Set(
  readdirSync(docsRoot)
    .filter((name) => /^pending-keys-.*\.json$/.test(name))
    .flatMap((name) => Object.keys(JSON.parse(readFileSync(new URL(name, docsRoot), "utf8")))),
);

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return /\.jsx?$/.test(entry.name) ? [full] : [];
  });

const files = walk(path.join(path.dirname(new URL(import.meta.url).pathname), "..", "src"));

// Only literal keys can be checked statically. t(variable) is skipped, which is
// why the one dynamic key we do have - today.js's greeting_key - has the
// translator's own empty-string fallback behind it.
const LITERAL = /\bt\(\s*"([A-Za-z0-9_]+)"/g;

test("every literal t() key exists in en.json", () => {
  const missing = new Map();
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    for (const [, key] of source.matchAll(LITERAL)) {
      if (!Object.hasOwn(english, key) && !pendingKeys.has(key)) {
        missing.set(key, (missing.get(key) || []).concat(path.relative(process.cwd(), file)));
      }
    }
  }
  assert.deepEqual([...missing.entries()], [], "these keys are asked for but not defined");
});

test("the server-side greeting keys are defined", () => {
  // today.js returns one of these rather than English prose, so they are only
  // reachable through a variable and the test above cannot see them.
  for (const key of ["greetingMorning", "greetingAfternoon", "greetingEvening"]) {
    assert.ok(Object.hasOwn(english, key), `${key} must exist for the Today screen`);
  }
});
