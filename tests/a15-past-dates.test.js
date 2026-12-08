import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/lib/fns/reminders.js", import.meta.url), "utf8");
const guard = source.slice(source.indexOf("const rejectIfPast"), source.indexOf("if (data.id) {"));

test("a date that can never come round is refused", () => {
  assert.match(guard, /payload\.date < todayDate/, "a past one-off date must be refused");
  assert.match(guard, /endDate < todayDate/, "a past end date must be refused");
  assert.match(guard, /endDate < payload\.date/, "an end before the start must be refused");
});

test("pausing a reminder does not skip the check", () => {
  // Saving a paused reminder with an end date in 2020 used to succeed. The
  // reminder then looked ordinary when somebody switched it back on, and never
  // fired - the same defect, deferred.
  assert.doesNotMatch(guard, /if \(!data\.active\) return;/, "the active short-circuit must not come back");
});

test("both write paths run the guard", () => {
  const calls = [...source.matchAll(/rejectIfPast\(access\.space\.timezone\)/g)];
  assert.equal(calls.length, 2, "the create path and the edit path must both call it");
});
