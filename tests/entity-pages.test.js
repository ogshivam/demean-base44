import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { entityPages } from "../src/lib/entity-pages.js";

test("reads all cursor pages without crossing the requested query", async () => {
  const calls = [];
  const entity = { filter: async (query, options) => {
    calls.push({ query, options });
    return options.cursor ? { items: [{ id: 2 }], has_more: false } : { items: [{ id: 1 }], has_more: true, next_cursor: "next" };
  } };
  const records = [];
  for await (const row of entityPages(entity, { care_space_id: "space" }, 1)) records.push(row.id);
  assert.deepEqual(records, [1, 2]);
  assert.deepEqual(calls.map((call) => call.query), [{ care_space_id: "space" }, { care_space_id: "space" }]);
});

test("fails instead of silently dropping records when a cursor cannot advance", async () => {
  const entity = { filter: async () => ({ items: [], has_more: true, next_cursor: "same" }) };
  await assert.rejects(async () => { for await (const row of entityPages(entity, {})) void row; }, /pagination did not advance/);
});

// The photograph on a memory page loaded successfully and then rendered at
// height 0: `Image` wraps the <img> in an inline-block span with no height of
// its own, so without an explicit ratio the whole figure collapsed and the
// patient saw an empty grey bar where their photograph should be.
test("memory detail pages give their photograph an aspect ratio", () => {
  for (const path of [
    "src/routes/_authed/patient/memories.$memoryId.jsx",
    "src/routes/_authed/caregiver/memories.$memoryId.jsx",
  ]) {
    const source = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
    assert.match(source, /aspectRatio="4 \/ 3"/, path);
  }
});
