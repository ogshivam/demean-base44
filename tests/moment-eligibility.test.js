import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isMomentEligible } from "../src/lib/moment-eligibility.js";

test("a plain, live, patient-visible memory is eligible", () => {
  assert.equal(isMomentEligible({ id: "m1" }), true);
});

test("archived, caregiver-only and moment-excluded memories are all ineligible", () => {
  assert.equal(isMomentEligible({ id: "m2", archived: true }), false);
  assert.equal(isMomentEligible({ id: "m3", visibility: "caregiver" }), false);
  assert.equal(isMomentEligible({ id: "m4", moment_excluded: true }), false);
});

test("no memory at all is ineligible", () => {
  assert.equal(isMomentEligible(null), false);
  assert.equal(isMomentEligible(undefined), false);
});

// T08: a memory excluded from Moments must also be excluded from Today's
// automatic memory-of-the-day — both call sites route through this one
// predicate rather than deciding independently.
test("Moments and Today's automatic pick both import the shared predicate", () => {
  const moments = readFileSync(new URL("../src/lib/fns/moments.js", import.meta.url), "utf8");
  const today = readFileSync(new URL("../src/lib/fns/today.js", import.meta.url), "utf8");
  assert.match(moments, /isMomentEligible/);
  assert.match(today, /isMomentEligible/);
});

// A routine's own attached cue memory is not "automatic retrieval" and must
// keep working even when that memory is excluded from Moments — so Today's
// routine-cue lookup must read the unfiltered memory list, not the eligible one.
test("Today filters eligibility only for the automatic pick, not for routine cues", () => {
  const today = readFileSync(new URL("../src/lib/fns/today.js", import.meta.url), "utf8");
  assert.match(today, /memories\.find\(\(memory\) => memory\.id === routine\.memory_id\)/);
  assert.match(today, /eligibleForOfDay = memories\.filter\(isMomentEligible\)/);
});
