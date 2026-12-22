import test from "node:test";
import assert from "node:assert/strict";
import { retrieveMemories, SCAN_CAP } from "../src/lib/memory-retrieval.js";

/** A fake entity client: one in-memory array, paged the way the platform pages. */
function fakeEntity(rows, pageSize = 200) {
  return {
    filter: async (_query, options) => {
      const limit = options?.limit || pageSize;
      const cursor = options?.cursor ? Number(options.cursor) : 0;
      const page = rows.slice(cursor, cursor + limit);
      const next = cursor + limit;
      return { items: page, has_more: next < rows.length, next_cursor: next < rows.length ? String(next) : null };
    },
  };
}

const row = (overrides) => ({
  id: "m",
  title: "An afternoon",
  body: "",
  place: "",
  memory_date: "",
  era: "",
  people: [],
  tags: [],
  created_date: "2026-01-01T00:00:00.000Z",
  ...overrides,
});

test("a question naming a person finds that memory even past the old 200-row window", async () => {
  const old = Array.from({ length: 250 }, (_, index) =>
    row({ id: `old-${index}`, title: `Filler ${index}`, created_date: `2020-01-${String((index % 27) + 1).padStart(2, "0")}` }),
  );
  const target = row({ id: "meera", title: "Meera's wedding", people: ["Meera"], created_date: "2015-06-02" });
  const rows = [...old, target];

  const results = await retrieveMemories(fakeEntity(rows), {}, "Who is Meera?");
  assert.ok(results.some((item) => item.id === "meera"), "the memory about Meera must be found");
});

test("a name match and a title match outrank a hit buried only in the story text", async () => {
  const byName = row({ id: "by-name", title: "A quiet morning", people: ["Asha"] });
  const byBody = row({ id: "by-body", title: "A quiet morning too", body: "Asha came by for tea." });
  const results = await retrieveMemories(fakeEntity([byBody, byName]), {}, "Asha");
  assert.equal(results[0].id, "by-name");
});

test("an alternative spelling of a name still finds the memory", async () => {
  const target = row({ id: "cat", title: "A visit", people: ["Catherine"] });
  const results = await retrieveMemories(fakeEntity([target]), {}, "Tell me about Katherine");
  assert.ok(results.some((item) => item.id === "cat"));
});

test("a short token matches a whole word only, never a substring", async () => {
  // "us" must not match inside "house" — the exact defect companion-facts.js
  // once had with "me"/"home" and "us"/"house".
  const decoy = row({ id: "decoy", title: "A lovely street", body: "There was a lovely house nearby." });
  const results = await retrieveMemories(fakeEntity([decoy]), {}, "us");
  assert.deepEqual(results, []);
});

test("place, tag and date words all contribute to the match", async () => {
  const byPlace = row({ id: "place", title: "A trip", place: "Goa" });
  const byTag = row({ id: "tag", title: "A trip", tags: ["Goa"] });
  const results = await retrieveMemories(fakeEntity([byPlace, byTag, row({ id: "none" })]), {}, "Goa");
  assert.deepEqual(
    results.map((item) => item.id).sort(),
    ["place", "tag"],
  );
});

test("an empty question falls back to newest first", async () => {
  const rows = [
    row({ id: "a", created_date: "2024-01-01" }),
    row({ id: "b", created_date: "2026-01-01" }),
    row({ id: "c", created_date: "2025-01-01" }),
  ];
  const results = await retrieveMemories(fakeEntity(rows), {}, "");
  assert.deepEqual(results.map((item) => item.id), ["b", "c", "a"]);
});

test("a question that matches nothing returns nothing, not a wrong guess", async () => {
  const results = await retrieveMemories(fakeEntity([row({ id: "only", title: "A picnic" })]), {}, "spaceship launch");
  assert.deepEqual(results, []);
});

test("retrieval is bounded: scanning stops at the cap even with more rows available", async () => {
  const calls = [];
  const bigRows = Array.from({ length: 50 }, (_, index) => row({ id: `r${index}` }));
  const entity = {
    filter: async (_q, options) => {
      calls.push(options);
      const limit = options?.limit || 200;
      const cursor = options?.cursor ? Number(options.cursor) : 0;
      const page = bigRows.slice(cursor, cursor + limit);
      const next = cursor + limit;
      return { items: page, has_more: true, next_cursor: String(next) };
    },
  };
  await retrieveMemories(entity, {}, "", { scanCap: 10, limit: 4 });
  // With an infinite has_more source, the only thing that stops the scan is
  // the cap — if this hangs or reads far more than one or two pages, the
  // bound is not real.
  const totalRead = calls.reduce((sum, options) => sum + (options?.limit || 0), 0);
  assert.ok(totalRead <= 200, `expected the scan to stop near the cap, read ${totalRead} rows worth of pages`);
});

test("SCAN_CAP is a sane, stated bound", () => {
  assert.ok(SCAN_CAP >= 500);
});

test("limit controls how many rows come back", async () => {
  const rows = Array.from({ length: 10 }, (_, index) => row({ id: `n${index}`, people: ["Sam"] }));
  const results = await retrieveMemories(fakeEntity(rows), {}, "Sam", { limit: 3 });
  assert.equal(results.length, 3);
});
