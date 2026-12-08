import test from "node:test";
import assert from "node:assert/strict";
import { describeRecurrence, isDateString, occursOn, nextOccurrence, reminderState } from "../src/lib/recurrence.js";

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

test("an end date stops a repeat on that day and never after it", () => {
  const course = { recurrence: "daily", date: "2025-03-01", end_date: "2025-03-10" };
  assert.equal(occursOn(course, "2025-02-28"), false, "before the start");
  assert.equal(occursOn(course, "2025-03-01"), true, "the start day");
  assert.equal(occursOn(course, "2025-03-10"), true, "the end day is included");
  assert.equal(occursOn(course, "2025-03-11"), false, "the day after the end");
  assert.equal(nextOccurrence(course, "2025-03-11"), "", "never again");
});

test("a reminder with no end date repeats for good", () => {
  for (const value of [undefined, "", null, "not-a-date", "2025-13-01"]) {
    assert.equal(
      occursOn({ recurrence: "daily", end_date: value }, "2099-01-01"),
      true,
      `end_date ${JSON.stringify(value)} must not stop the reminder`,
    );
  }
});

test("an end date applies to weekly, monthly and custom repeats too", () => {
  assert.equal(occursOn({ recurrence: "weekly", weekday: 1, end_date: "2025-03-10" }, "2025-03-17"), false);
  assert.equal(occursOn({ recurrence: "monthly", month_day: 5, end_date: "2025-03-10" }, "2025-04-05"), false);
  const custom = { recurrence: "custom", date: "2025-03-01", interval_count: 2, interval_unit: "days", end_date: "2025-03-05" };
  assert.equal(occursOn(custom, "2025-03-05"), true);
  assert.equal(occursOn(custom, "2025-03-07"), false);
});

test("describeRecurrence reads the end date back, and never on a one-off", () => {
  assert.equal(describeRecurrence({ recurrence: "daily", end_date: "2025-03-10" }), "Every day, until 2025-03-10");
  assert.equal(describeRecurrence({ recurrence: "once", date: "2025-03-01", end_date: "2025-03-10" }), "Once, on 2025-03-01");
});

