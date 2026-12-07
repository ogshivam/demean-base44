import test from "node:test";
import assert from "node:assert/strict";
import { latestRoutineLog } from "../src/lib/routine-log-order.js";
test("duplicate routine logs resolve consistently regardless of response order", () => {
  const rows = [{ id: "a", routine_id: "r", created_date: "2026-12-06T10:00:00Z" }, { id: "b", routine_id: "r", created_date: "2026-12-06T10:01:00Z" }];
  assert.equal(latestRoutineLog(rows, "r").id, "b");
  assert.equal(latestRoutineLog([...rows].reverse(), "r").id, "b");
});
