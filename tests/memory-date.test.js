import test from "node:test";
import assert from "node:assert/strict";
import { classifyMemoryDate, buildTimeline } from "../src/lib/memory-date.js";

test("an exact date is classified exact and keeps its own string", () => {
  assert.deepEqual(classifyMemoryDate("1975-06-02"), { kind: "exact", year: 1975, display: "1975-06-02", sort_key: "1975-06-02" });
});

test("a year alone is classified year, never promoted to a day", () => {
  const result = classifyMemoryDate("1975");
  assert.equal(result.kind, "year");
  assert.equal(result.year, 1975);
  // The day must never be invented, even internally for sorting.
  assert.ok(!/1975-06/.test(result.sort_key));
});

test("blank, prose or garbage text is unknown, never guessed into a date", () => {
  for (const value of ["", "summer", "a long time ago", "not-a-date", undefined, null]) {
    assert.equal(classifyMemoryDate(value).kind, "unknown");
  }
});

test("buildTimeline never calls Date parsing and never crashes on odd input", () => {
  // If this module ever reintroduces new Date(), a string like "1975" would
  // silently become 1975-01-01T00:00:00Z — exactly the bug this guards.
  const rows = [
    { id: "a", memory_date: "1975-06-02" },
    { id: "b", memory_date: "1975" },
    { id: "c", memory_date: "" },
    { id: "d", memory_date: "1980-01-01" },
    { id: "e", memory_date: "not a date" },
  ];
  const { years, undated } = buildTimeline(rows);
  assert.deepEqual(undated.map((row) => row.id), ["c", "e"]);
  assert.deepEqual(years.map((group) => group.year), [1975, 1980]);
  // Within 1975, the year-only entry and the exact entry both appear, and
  // the year-only one keeps its own display string rather than a fabricated day.
  const year1975 = years[0].items;
  assert.deepEqual(year1975.map((row) => row.id), ["b", "a"]);
  assert.equal(year1975.find((row) => row.id === "b").timeline_kind, "year");
  assert.equal(year1975.find((row) => row.id === "b").timeline_display, "1975");
});

test("every memory ends up either dated or undated, none dropped", () => {
  const rows = Array.from({ length: 9 }, (_, index) => ({ id: `m${index}`, memory_date: index % 3 === 0 ? "" : "1990" }));
  const { years, undated } = buildTimeline(rows);
  const seen = new Set([...undated.map((r) => r.id), ...years.flatMap((g) => g.items.map((r) => r.id))]);
  assert.equal(seen.size, 9);
});
