import test from "node:test";
import assert from "node:assert/strict";
import { careProfileReviewState, formatPatientGreeting, patientGreetingName } from "../src/lib/patient-greeting.js";

test("patient greeting never presents an unreviewed or inaccessible name", () => {
  const profile = { preferred_name: "Margaret", profile_reviewed_at: "2026-12-06" };
  assert.equal(formatPatientGreeting("Good evening", patientGreetingName(profile, true)), "Good evening, Margaret.");
  assert.equal(formatPatientGreeting("Good evening", patientGreetingName(profile, false)), "Good evening.");
  assert.equal(formatPatientGreeting("Good evening", patientGreetingName({ ...profile, profile_reviewed_at: null }, true)), "Good evening.");
  assert.equal(formatPatientGreeting("Good evening", patientGreetingName(null, true)), "Good evening.");
});

test("caregiver review prompt distinguishes permission, missing and unreviewed profiles", () => {
  assert.equal(careProfileReviewState(null, false), null);
  assert.equal(careProfileReviewState(null, true), "missing");
  assert.equal(careProfileReviewState({ preferred_name: "Margaret" }, true), "needs_review");
  assert.equal(careProfileReviewState({ preferred_name: "Margaret", profile_reviewed_at: "today" }, true), null);
});
