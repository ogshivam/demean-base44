import test from "node:test";
import assert from "node:assert/strict";
import { pickRoutineLog } from "../src/lib/routine-log-pick.js";

/**
 * A16 regression guard.
 *
 * completeRoutine and snoozeRoutine both read-then-write, and the entity API
 * has no unique index, so a double tap can leave two RoutineLog rows for one
 * routine on one day. Whichever the reader happened to see first decided
 * whether the screen said "done" — so it could flip between reloads.
 */

test("no rows gives nothing", () => {
  assert.equal(pickRoutineLog([]), null);
  assert.equal(pickRoutineLog(undefined), null);
});

test("done beats snoozed regardless of order", () => {
  const done = { id: "a", status: "done", done_at: "2026-12-07T08:00:00Z" };
  const snoozed = { id: "b", status: "snoozed", created_date: "2026-12-07T09:00:00Z" };
  assert.equal(pickRoutineLog([snoozed, done]).id, "a");
  assert.equal(pickRoutineLog([done, snoozed]).id, "a");
});

test("within the same status the newest wins", () => {
  const older = { id: "a", status: "done", done_at: "2026-12-07T08:00:00Z" };
  const newer = { id: "b", status: "done", done_at: "2026-12-07T10:00:00Z" };
  assert.equal(pickRoutineLog([older, newer]).id, "b");
  assert.equal(pickRoutineLog([newer, older]).id, "b");
});

test("the choice does not depend on input order", () => {
  const rows = [
    { id: "a", status: "snoozed", created_date: "2026-12-07T11:00:00Z" },
    { id: "b", status: "done", done_at: "2026-12-07T09:00:00Z" },
    { id: "c", status: "snoozed", created_date: "2026-12-07T12:00:00Z" },
  ];
  const first = pickRoutineLog(rows).id;
  assert.equal(pickRoutineLog([...rows].reverse()).id, first);
  assert.equal(first, "b", "a completed routine must not be downgraded to snoozed");
});

test("rows with no timestamps still resolve to one deterministic row", () => {
  const rows = [{ id: "a", status: "done" }, { id: "b", status: "done" }];
  assert.equal(pickRoutineLog(rows).id, pickRoutineLog([...rows].reverse()).id);
});
