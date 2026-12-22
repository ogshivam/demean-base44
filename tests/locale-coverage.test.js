import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const root = new URL("../src/", import.meta.url);
const english = JSON.parse(readFileSync(new URL("locales/en.json", root), "utf8"));

// Parallel workstreams parked their new keys in docs/pending-keys-*.json
// rather than all editing the locale files at once. Those are now merged into
// en/hi/mr, so this test is strict again: a key that only exists in a pending
// file is NOT covered. Anything still listed there is debt, and the test below
// says so by name.
const docsRoot = new URL("../docs/", import.meta.url);
const stillPending = new Set(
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
      if (!Object.hasOwn(english, key)) {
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

// The parked keys were a coordination device, not a destination. Once a key is
// in en.json it must leave the pending file, or the next merge quietly skips it.
test("no pending key is still waiting now that they are merged", () => {
  const unmerged = [...stillPending].filter((key) => !Object.hasOwn(english, key));
  assert.deepEqual(unmerged, [], "these keys were parked and never merged into en.json");
});
