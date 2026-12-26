// Regressions for the round-2 signed-in findings (QA2-01 … QA2-07).
// Each test states the behaviour that was observed to be wrong.
import test from "node:test";
import assert from "node:assert/strict";
import { bucketDay, effectiveTime, nowAndNext, withEffectiveTimes, zonedClock } from "../src/lib/dayBuckets.js";
import { ACKNOWLEDGE_EARLY_MINUTES, canAcknowledgeAt } from "../src/lib/recurrence.js";

const NOW = Date.parse("2026-12-27T03:30:00Z"); // 09:00 in Asia/Kolkata
const item = (time_of_day, title, extra = {}) => ({ time_of_day, title, done: false, ...extra });
const inMinutes = (count) => new Date(NOW + count * 60000).toISOString();

test("QA2-05: a postponed reminder is next, at the time it returns — not now", () => {
  // Observed: an 08:00 reminder put off for 30 minutes still sat under "Now".
  const day = withEffectiveTimes(
    [item("08:00", "Tablets", { snoozed_until: inMinutes(30) }), item("13:00", "Lunch")],
    9 * 60,
    NOW,
  );
  const { current, upcoming } = nowAndNext(day, 9 * 60);
  assert.equal(current, null);
  assert.equal(upcoming.title, "Tablets");
  assert.equal(effectiveTime(upcoming), "09:30");
});

test("QA2-05: once the postponement has passed, the reminder is now again", () => {
  const day = withEffectiveTimes([item("08:00", "Tablets", { snoozed_until: inMinutes(-1) })], 9 * 60, NOW);
  assert.equal(day[0].resting, undefined);
  assert.equal(nowAndNext(day, 9 * 60).current.title, "Tablets");
});

test("QA2-05: a postponed item is sorted to its new time on the Today list", () => {
  const day = withEffectiveTimes(
    [item("08:00", "Tablets", { snoozed_until: inMinutes(120) }), item("09:30", "Walk")],
    9 * 60,
    NOW,
  );
  const { now, next } = bucketDay(day, 9 * 60);
  assert.deepEqual(now.map((entry) => entry.title), ["Walk"]);
  assert.deepEqual(next.map((entry) => entry.title), ["Tablets"]);
});

test("QA2-05: something done is never held back by an old postponement", () => {
  const [done] = withEffectiveTimes([item("08:00", "Tablets", { done: true, snoozed_until: inMinutes(30) })], 540, NOW);
  assert.equal(done.resting, undefined);
});

test("QA2-05: the screens read the device clock in the care space's time zone", () => {
  assert.deepEqual(zonedClock(NOW, "Asia/Kolkata"), { date: "2026-12-27", minutes: 540 });
  assert.deepEqual(zonedClock(NOW, "America/Los_Angeles"), { date: "2026-12-26", minutes: 19 * 60 + 30 });
  assert.equal(zonedClock(NOW, "Not/AZone"), null);
});

test("QA2-01: anything listed under Now can be marked done", () => {
  // Observed: a reminder under "Now" offered only "Remind me later" and "Ask for help".
  const minutes = 9 * 60;
  const day = [item("09:00", "Tablets"), item("09:45", "Walk"), item("09:46", "Tea")];
  bucketDay(day, minutes).now.forEach((entry) => assert.equal(canAcknowledgeAt(entry.time_of_day, minutes), true, entry.title));
  assert.equal(canAcknowledgeAt("09:46", minutes), false);
  assert.equal(ACKNOWLEDGE_EARLY_MINUTES, 45);
});

// QA2-02 — observations
const { observationChangedSince, observationChanges, pickObservation } = await import("../src/lib/observation-day.js");

test("QA2-02: a day saved several times is read as its latest record", () => {
  // Observed: every save created another row, and the form reopened blank.
  const rows = [
    { id: "a", updated_date: "2026-12-27T04:00:00Z", mood: "calm" },
    { id: "b", updated_date: "2026-12-27T09:00:00Z", mood: "restless" },
    { id: "c", created_date: "2026-12-27T06:00:00Z", mood: "tired" },
  ];
  assert.equal(pickObservation(rows).id, "b");
  assert.equal(pickObservation([]), null);
});

test("QA2-02: a field that was not sent is not blanked", () => {
  assert.deepEqual(observationChanges({ mood: "  calm ", sleep: "", loaded_stamp: "x", on_date: "2026-12-27" }), {
    mood: "calm",
    sleep: "",
  });
  assert.deepEqual(observationChanges({}), {});
});

test("QA2-02: a save over somebody else's newer edit is noticed", () => {
  const existing = { id: "a", updated_date: "2026-12-27T09:00:00Z" };
  assert.equal(observationChangedSince(existing, "2026-12-27T09:00:00Z"), false);
  assert.equal(observationChangedSince(existing, "2026-12-27T04:00:00Z"), true);
  // Nothing on record, or a form that loaded nothing: there is no one to overwrite.
  assert.equal(observationChangedSince(null, "2026-12-27T04:00:00Z"), false);
  assert.equal(observationChangedSince(existing, ""), false);
});

// QA2-03 / QA2-04 — refused and failed reads
const { failureKind, keepsLoadedData, retryWaitSeconds } = await import("../src/lib/errorStatus.js");
const failure = (status, extra = {}) => Object.assign(new Error("x"), status ? { status } : {}, extra);

test("QA2-03: a rate limit, a dropped connection and a refusal are told apart", () => {
  assert.equal(failureKind(failure(429)), "limited");
  assert.equal(failureKind(new TypeError("Failed to fetch")), "unreachable");
  assert.equal(failureKind(failure()), "failed");
  assert.equal(failureKind(failure(403)), "denied");
  assert.equal(failureKind(failure(500)), "failed");
});

test("QA2-03: the retry waits as long as the server asked, within reason", () => {
  assert.equal(retryWaitSeconds(failure(429, { retryAfter: 7.2 })), 8);
  assert.equal(retryWaitSeconds(failure(429, { retryAfter: 9999 })), 120);
  assert.equal(retryWaitSeconds(failure(429)), 20);
});

test("QA2-03/04: loaded data survives a pause or an outage, never a refusal", () => {
  for (const status of [429, 500, 503]) assert.equal(keepsLoadedData(failure(status)), true, String(status));
  assert.equal(keepsLoadedData(failure()), true);
  // Access withdrawn, signed out, or the record gone: it must leave the screen.
  for (const status of [401, 403, 404]) assert.equal(keepsLoadedData(failure(status)), false, String(status));
});

// Unconfirmed-reminder follow-up
const { reminderNeedsFollowUp } = await import("../src/lib/reminder-due.js");
const today = { date: "2026-12-27", minutes: 9 * 60 };
const delivered = (minutesAgo, extra = {}) => ({
  active: true,
  time_of_day: "08:00",
  last_delivered_on: today.date,
  delivery_claim_at: new Date(NOW - minutesAgo * 60000).toISOString(),
  ...extra,
});

test("follow-up: the family is told 30 minutes after delivery, not before and not hours later", () => {
  assert.equal(reminderNeedsFollowUp(delivered(29), today, NOW), false);
  assert.equal(reminderNeedsFollowUp(delivered(30), today, NOW), true);
  assert.equal(reminderNeedsFollowUp(delivered(179), today, NOW), true);
  assert.equal(reminderNeedsFollowUp(delivered(180), today, NOW), false);
});

test("follow-up: the wait restarts when a postponed reminder comes back", () => {
  // 08:00 reminder, put off, re-delivered at 08:30 (delivery_claim_at). At 08:50 it is 20 minutes old.
  assert.equal(reminderNeedsFollowUp(delivered(20), today, NOW), false);
  // Still postponed: nothing is owed yet.
  assert.equal(reminderNeedsFollowUp(delivered(60, { snoozed_until: inMinutes(10) }), today, NOW), false);
});

test("follow-up: never for something done, set aside, not needing confirmation, or not delivered today", () => {
  assert.equal(reminderNeedsFollowUp(delivered(60, { last_acknowledged_on: today.date }), today, NOW), false);
  assert.equal(reminderNeedsFollowUp(delivered(60, { dismissed_on: today.date }), today, NOW), false);
  assert.equal(reminderNeedsFollowUp(delivered(60, { requires_ack: false }), today, NOW), false);
  assert.equal(reminderNeedsFollowUp(delivered(60, { last_delivered_on: "2026-12-26" }), today, NOW), false);
  assert.equal(reminderNeedsFollowUp(delivered(60, { delivery_claim_at: "" }), today, NOW), false);
  assert.equal(reminderNeedsFollowUp(delivered(60, { archived: true }), today, NOW), false);
});

test("follow-up: a reminder whose postponement has just ended is re-delivered first", () => {
  assert.equal(reminderNeedsFollowUp(delivered(60, { snoozed_until: inMinutes(-1) }), today, NOW), false);
});
