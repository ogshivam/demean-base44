import test from "node:test";
import assert from "node:assert/strict";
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
