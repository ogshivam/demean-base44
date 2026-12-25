// Regressions for defects found by the signed-in browser pass of 2026-12-26.
// Each test states the behaviour that was observed to be wrong.
import test from "node:test";
import assert from "node:assert/strict";
import { failureKind, httpStatusOf, withStatus } from "../src/lib/errorStatus.js";
import { bucketDay, nowAndNext } from "../src/lib/dayBuckets.js";
import { MAX_OWNED_SPACES, canOwnAnotherSpace } from "../src/lib/permissions.js";

const at = (time_of_day, title, done = false) => ({ time_of_day, title, done });

test("just after midnight the home display names the first thing of the day", () => {
  // Observed at 00:03 with reminders from 09:00: both cards said nothing was planned.
  const day = [at("09:00", "Tablets"), at("13:00", "Lunch"), at("18:30", "Walk")];
  const { current, upcoming, anything } = nowAndNext(day, 3);
  assert.equal(current, null);
  assert.equal(upcoming.title, "Tablets");
  assert.equal(anything, true);
});

test("an empty day is the only day with nothing planned", () => {
  assert.deepEqual(nowAndNext([], 600), { current: null, upcoming: null, anything: false });
});

test("now is the open item closest to the present, and next skips what is done", () => {
  const day = [at("08:00", "Breakfast", true), at("09:00", "Tablets"), at("09:30", "Call", true), at("12:00", "Lunch")];
  const { current, upcoming } = nowAndNext(day, 9 * 60 + 10);
  assert.equal(current.title, "Tablets");
  assert.equal(upcoming.title, "Lunch");
});

test("after the last item, nothing is next but the day still had a plan", () => {
  const { current, upcoming, anything } = nowAndNext([at("09:00", "Tablets", true)], 22 * 60);
  assert.equal(current, null);
  assert.equal(upcoming, null);
  assert.equal(anything, true);
});

test("Today's three buckets are unchanged by the move to a shared file", () => {
  const day = [at("09:00", "a"), at("10:00", "b"), at("11:00", "c"), at("12:00", "d"), at("20:00", "e")];
  const { now, next, later } = bucketDay(day, 9 * 60);
  assert.deepEqual([now, next, later].map((list) => list.map((item) => item.title)), [["a"], ["b", "c"], ["d", "e"]]);
});

test("a status is only taken from an error when it is an HTTP error status", () => {
  assert.equal(httpStatusOf(Object.assign(new Error("x"), { status: 403 })), 403);
  assert.equal(httpStatusOf(Object.assign(new Error("x"), { status: "401" })), 401);
  for (const bad of [undefined, null, 200, 302, 600, "forbidden", 403.5]) {
    assert.equal(httpStatusOf({ status: bad }), null, String(bad));
  }
  assert.equal(httpStatusOf(null), null);
});

test("the response status is put back on the error the browser received", () => {
  // The framework delivers `new Error(message)` and nothing else.
  assert.equal(withStatus(new Error("Unauthorized"), 401).status, 401);
  assert.equal(withStatus(new Error("ok body, no error status"), 200).status, undefined);
  assert.equal(withStatus(new Error("never fetched"), undefined).status, undefined);
  // An error that already says what it is keeps saying it.
  assert.equal(withStatus(Object.assign(new Error("x"), { status: 429 }), 500).status, 429);
  // A redirect or a thrown non-error passes through untouched.
  const thrown = { isRedirect: true };
  assert.equal(withStatus(thrown, 500), thrown);
  assert.equal(thrown.status, undefined);
});

test("a refusal, a lost session and a failure are three different things to a screen", () => {
  assert.equal(failureKind(withStatus(new Error("no"), 403)), "denied");
  assert.equal(failureKind(withStatus(new Error("Unauthorized"), 401)), "signed-out");
  assert.equal(failureKind(withStatus(new Error("boom"), 500)), "failed");
  assert.equal(failureKind(new Error("network")), "failed");
});

test("an account can own several care spaces, up to a ceiling", () => {
  const owner = { role: "owner" };
  assert.equal(canOwnAnotherSpace([]), true);
  assert.equal(canOwnAnotherSpace([owner, { role: "caregiver" }, { role: "patient" }]), true);
  assert.equal(canOwnAnotherSpace(Array(MAX_OWNED_SPACES - 1).fill(owner)), true);
  assert.equal(canOwnAnotherSpace(Array(MAX_OWNED_SPACES).fill(owner)), false);
  // Being a caregiver in many places is not a reason to refuse.
  assert.equal(canOwnAnotherSpace(Array(20).fill({ role: "caregiver" })), true);
});
