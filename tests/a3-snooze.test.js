import test from "node:test";
import assert from "node:assert/strict";
import { snoozedReminderDue } from "../src/lib/recurrence.js";

test("a snoozed reminder becomes due at its postponed time in the care-space day", () => {
  const now = Date.parse("2026-12-06T05:00:00Z");
  assert.equal(snoozedReminderDue("2026-12-06T04:50:00Z", "2026-12-06", "Asia/Kolkata", now), true);
  assert.equal(snoozedReminderDue("2026-12-06T05:10:00Z", "2026-12-06", "Asia/Kolkata", now), false);
  assert.equal(snoozedReminderDue("2026-12-05T18:00:00Z", "2026-12-06", "Asia/Kolkata", now), false);
  assert.equal(snoozedReminderDue("invalid", "2026-12-06", "Asia/Kolkata", now), false);
});
