import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");

const server = read("../src/lib/server/calendar-sync.server.js");
const fns = read("../src/lib/fns/calendar-sync.js");

// A routine removed in Demean must not stay in a caregiver's calendar while
// the app reports it gone. The earlier code caught every delete failure,
// deleted the link anyway and returned a success count, which left an orphaned
// event that nothing could ever retry.
test("a failed calendar delete never silently drops the link", () => {
  assert.doesNotMatch(
    server,
    /deleteCalendarEvent\([^)]*\)\.catch\(\(\) => \{\}\)/,
    "a swallowed delete failure is how the orphaned event came back",
  );
  assert.doesNotMatch(fns, /deleteCalendarEvent\([^)]*\)\.catch\(\(\) => \{\}\)/);
  // The link is kept and marked instead, so the next sync retries it.
  assert.match(server, /remove_failed_at/);
});

test("removal is reported by what actually happened", () => {
  // Not `stale.length` or `links.length` - those count what was attempted.
  assert.match(server, /return \{ removed: removed\.length, pending: failed\.length \}/);
  assert.match(fns, /removed: removal\.removed, pending_removal: removal\.pending/);
  assert.doesNotMatch(fns, /removed: stale\.length/);
  assert.doesNotMatch(fns, /ok: true, removed: links\.length/);
});

test("a sync retries whatever the last removal could not take off", () => {
  assert.match(fns, /!planned\.has\(link\.routine_id\) \|\| link\.remove_failed_at/);
});

test("the caregiver is told when their calendar still holds an event", () => {
  const card = read("../src/components/routines/CalendarSyncCard.jsx");
  assert.match(card, /pending_removal/);
  assert.match(fns, /pending_removal: links\.filter\(\(link\) => link\.remove_failed_at\)\.length/);
});
