import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isScheduledOn, scheduledOn } from "../src/lib/scheduled-today.js";
import { entityPages } from "../src/lib/entity-pages.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const trends = read("src/lib/fns/trends.js");
const engagement = read("src/lib/fns/engagement.js");
const checkins = read("src/lib/fns/checkins.js");

// T03. An active Monday routine is not a missed routine on a Thursday. The
// denominator is what was scheduled that day, and an empty days_of_week has
// always meant "every day" — that is what the routine editor promises.
test("a routine with no chosen days runs every day", () => {
  for (let weekday = 0; weekday < 7; weekday += 1) {
    assert.equal(isScheduledOn({ days_of_week: [] }, weekday), true);
    assert.equal(isScheduledOn({}, weekday), true);
  }
});

test("a routine with chosen days runs only on those days", () => {
  const monday = { days_of_week: [1] };
  assert.equal(isScheduledOn(monday, 1), true);
  assert.equal(isScheduledOn(monday, 4), false);
});

test("scheduledOn keeps only the day's routines", () => {
  const routines = [
    { id: "a", days_of_week: [1] },
    { id: "b", days_of_week: [] },
    { id: "c", days_of_week: [4, 5] },
  ];
  assert.deepEqual(scheduledOn(routines, 4).map((r) => r.id), ["b", "c"]);
  assert.deepEqual(scheduledOn(routines, 1).map((r) => r.id), ["a", "b"]);
  assert.deepEqual(scheduledOn(null, 1), []);
});

// T01 / T02. Both screens combine resources that are granted separately. A
// caregiver trusted with check-ins but not with the memory library must not
// read memory titles out of a trend line, nor routine names out of an
// observation.
test("trends gates each series on its own grant", () => {
  assert.match(trends, /access\.can\("routines", "view"\)/);
  assert.match(trends, /access\.can\("memories", "view"\)/);
  assert.match(trends, /mayRoutines \? collect\(db\.RoutineLog/);
  assert.match(trends, /mayMemories \? collect\(db\.Memory/);
  assert.match(trends, /mayRoutines \? collect\(db\.Routine,/);
});

test("trends reports what the reader may not see, rather than showing zero", () => {
  assert.match(trends, /available: \{ routines: mayRoutines/);
});

test("engagement gates routines on the routines grant", () => {
  assert.match(engagement, /const mayRoutines = access\.can\("routines", "view"\)/);
  assert.match(engagement, /mayRoutines \? collect\(db\.RoutineLog/);
  assert.match(engagement, /mayRoutines\n?\s*\? collect\(db\.Routine,/);
});

test("engagement counts only the routines scheduled for today", () => {
  assert.match(engagement, /scheduledOn\(routinePage, zonedNow\(/);
  assert.doesNotMatch(engagement, /const activeIds/);
});

// T04 / T05. Fixed record limits silently undercounted a busy care space, and
// a flat number with nothing behind it reads as fact.
test("no analytics query carries a fixed record ceiling", () => {
  for (const [name, source] of [["trends", trends], ["engagement", engagement]]) {
    const caps = source.match(/limit: \d+/g) || [];
    // The patient profile is a single row; everything else is paged.
    assert.deepEqual(
      caps.filter((cap) => cap !== "limit: 1" && cap !== "limit: 50"),
      [],
      `${name} still has a fixed limit`,
    );
  }
});

test("caregiver check-in history is paged, not cut at fourteen", () => {
  assert.doesNotMatch(checkins, /limit: 14/);
  assert.match(checkins, /entityPages\(/);
});

// The paging helper now forwards sort order; without it the newest-first
// history would come back in storage order.
test("entityPages forwards query options such as sort", async () => {
  const calls = [];
  const entity = {
    filter: async (query, options) => {
      calls.push(options);
      return { items: [{ id: calls.length }], has_more: calls.length < 2, next_cursor: `c${calls.length}` };
    },
  };
  const rows = [];
  for await (const row of entityPages(entity, { care_space_id: "x" }, 200, { sort: "-on_date" })) rows.push(row);
  assert.equal(rows.length, 2);
  assert.equal(calls[0].sort, "-on_date");
  assert.equal(calls[1].sort, "-on_date");
  assert.equal(calls[1].cursor, "c1");
});
