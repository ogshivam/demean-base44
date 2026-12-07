import test from "node:test";
import assert from "node:assert/strict";
import { reminderDue, reminderDeliveryUnconfirmed } from "../src/lib/reminder-due.js";

const now = { date: "2026-12-06", minutes: 600 };
const reminder = { active: true, recurrence: "daily", time_of_day: "10:00" };

test("an overdue dispatch without a recorded delivery is visible to caregivers", () => {
  assert.equal(reminderDeliveryUnconfirmed({ ...reminder, time_of_day: "09:45" }, now), true);
  assert.equal(reminderDeliveryUnconfirmed({ ...reminder, time_of_day: "09:46" }, now), false);
  assert.equal(reminderDeliveryUnconfirmed({ ...reminder, time_of_day: "09:30", last_delivered_on: now.date }, now), false);
  assert.equal(reminderDeliveryUnconfirmed({ ...reminder, last_delivered_on: now.date, last_delivery_outcome_on: now.date, last_delivery_outcome: "no_devices" }, now), true);
  assert.equal(reminderDeliveryUnconfirmed({ ...reminder, last_delivered_on: now.date, last_delivery_outcome_on: now.date, last_delivery_outcome: "suppressed" }, now), false);
  assert.equal(reminderDeliveryUnconfirmed({ ...reminder, time_of_day: "09:30", last_acknowledged_on: now.date }, now), false);
});

test("only reminders due within the preceding two hours are eligible", () => {
  assert.equal(reminderDue(reminder, now), true);
  assert.equal(reminderDue({ ...reminder, time_of_day: "10:01" }, now), false);
  assert.equal(reminderDue({ ...reminder, time_of_day: "09:46" }, now), true);
  assert.equal(reminderDue({ ...reminder, time_of_day: "09:45" }, now), true);
  assert.equal(reminderDue({ ...reminder, time_of_day: "bad" }, now), false);
});

test("completed, archived, snoozed and previously delivered reminders are skipped", () => {
  assert.equal(reminderDue({ ...reminder, archived: true }, now), false);
  assert.equal(reminderDue({ ...reminder, last_delivered_on: now.date }, now), false);
  assert.equal(reminderDue({ ...reminder, last_acknowledged_on: now.date }, now), false);
  assert.equal(reminderDue({ ...reminder, dismissed_on: now.date }, now), false);
  assert.equal(reminderDue({ ...reminder, snoozed_until: "2026-12-06T10:30:00Z" }, now, Date.parse("2026-12-06T10:00:00Z")), false);
  assert.equal(reminderDue({ ...reminder, last_delivered_on: now.date, snoozed_until: "2026-12-06T10:30:00Z" }, now, Date.parse("2026-12-06T10:32:00Z")), true);
  assert.equal(reminderDue({ ...reminder, snoozed_until: "2026-12-06T10:30:00Z" }, now, Date.parse("2026-12-06T10:46:00Z")), true);
});

test("a delayed scheduler catches up on a due reminder and an expired snooze", () => {
  assert.equal(reminderDue({ ...reminder, time_of_day: "08:30" }, now), true);
  assert.equal(reminderDue({ ...reminder, time_of_day: "07:59" }, now), false);
  assert.equal(reminderDue({ ...reminder, snoozed_until: "2026-12-06T09:30:00Z" }, now, Date.parse("2026-12-06T10:00:00Z")), true);
});

test("a one-off snoozed past midnight can still become due", () => {
  const oneOff = { active: true, recurrence: "once", date: "2026-12-05", time_of_day: "23:50", snoozed_until: "2026-12-06T00:10:00Z" };
  assert.equal(reminderDue(oneOff, { date: "2026-12-06", minutes: 15 }, Date.parse("2026-12-06T00:15:00Z")), true);
});
