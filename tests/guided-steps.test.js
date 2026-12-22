import test from "node:test";
import assert from "node:assert/strict";
import { clampStep, isAssistanceLevel, isLastStep, nextStep, previousStep } from "../src/lib/guided-steps.js";

test("clampStep stays in range, including empty lists", () => {
  assert.equal(clampStep(0, 0), 0);
  assert.equal(clampStep(-5, 4), 0);
  assert.equal(clampStep(99, 4), 3);
  assert.equal(clampStep(2, 4), 2);
  assert.equal(clampStep(NaN, 4), 0);
});

test("nextStep advances but never runs past the last step", () => {
  assert.equal(nextStep(0, 3), 1);
  assert.equal(nextStep(1, 3), 2);
  assert.equal(nextStep(2, 3), 2);
  assert.equal(nextStep(0, 0), 0);
});

test("previousStep retreats but never goes below zero", () => {
  assert.equal(previousStep(2, 3), 1);
  assert.equal(previousStep(0, 3), 0);
  assert.equal(previousStep(0, 0), 0);
});

test("isLastStep is true only on the final index, and never on an empty list", () => {
  assert.equal(isLastStep(2, 3), true);
  assert.equal(isLastStep(1, 3), false);
  assert.equal(isLastStep(0, 0), false);
});

test("isAssistanceLevel accepts only the known levels", () => {
  assert.equal(isAssistanceLevel("alone"), true);
  assert.equal(isAssistanceLevel("prompted"), true);
  assert.equal(isAssistanceLevel("helped"), true);
  assert.equal(isAssistanceLevel("other"), false);
  assert.equal(isAssistanceLevel(undefined), false);
});
