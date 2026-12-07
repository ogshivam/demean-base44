import test from "node:test";
import assert from "node:assert/strict";
import { isDateString, occursOn, nextOccurrence, reminderState } from "../src/lib/recurrence.js";

test("rejects impossible calendar dates", () => {
  assert.equal(isDateString("2025-02-29"), false);
  assert.equal(isDateString("2024-02-29"), true);
  assert.equal(isDateString("2025-13-01"), false);
});

test("monthly reminders clamp to the last day without shifting following months", () => {
  const reminder = { recurrence: "monthly", date: "2024-01-31", month_day: 31 };
  assert.equal(occursOn(reminder, "2024-02-29"), true);
  assert.equal(occursOn(reminder, "2024-03-30"), false);
  assert.equal(occursOn(reminder, "2024-03-31"), true);
});

test("custom intervals respect the start date", () => {
  const reminder = { recurrence: "custom", date: "2025-01-01", interval_count: 2, interval_unit: "weeks" };
  assert.equal(occursOn(reminder, "2024-12-18"), false);
  assert.equal(nextOccurrence(reminder, "2025-01-02"), "2025-01-15");
});

test("completed reminders take precedence over delivery and snooze", () => {
  assert.equal(reminderState({ last_acknowledged_on: "2025-01-01", last_delivered_on: "2025-01-01" }, "2025-01-01"), "done");
});

test("a recurring reminder ends after its inclusive end date", () => {
  const reminder = { recurrence: "daily", end_date: "2026-12-07" };
  assert.equal(occursOn(reminder, "2026-12-07"), true);
  assert.equal(occursOn(reminder, "2026-12-08"), false);
});
