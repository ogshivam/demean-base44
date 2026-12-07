import test from "node:test";
import assert from "node:assert/strict";
import { reminderInCatchupWindow } from "../src/lib/recurrence.js";

test("reminders are due only from their scheduled time through two hours later", () => {
  assert.equal(reminderInCatchupWindow("08:00", 479), false);
  assert.equal(reminderInCatchupWindow("08:00", 480), true);
  assert.equal(reminderInCatchupWindow("08:00", 600), true);
  assert.equal(reminderInCatchupWindow("08:00", 601), false);
  assert.equal(reminderInCatchupWindow("bad", 0), false);
});
