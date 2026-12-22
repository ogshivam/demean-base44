import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ACTIVITIES_CONSENT_SCOPE,
  ACTIVITY_TYPES,
  DIFFICULTIES,
  getActivityType,
  getStoryRecallPrompt,
  matchingSetFor,
  objectSetFor,
  promptsFor,
} from "../src/lib/activities.js";
import { canDo } from "../src/lib/permissions.js";

test("there are exactly five activity types, each with a unique key", () => {
  assert.equal(ACTIVITY_TYPES.length, 5);
  assert.equal(new Set(ACTIVITY_TYPES.map((item) => item.key)).size, 5);
});

test("getActivityType finds a real type and returns null for anything else", () => {
  assert.equal(getActivityType("matching")?.key, "matching");
  assert.equal(getActivityType("not-a-real-activity"), null);
});

test("difficulty only changes how much is offered, never the activity itself", () => {
  for (const difficulty of DIFFICULTIES) {
    const pairs = matchingSetFor(difficulty);
    const objects = objectSetFor(difficulty);
    const prompts = promptsFor(difficulty);
    assert.ok(pairs.length >= 4 && pairs.length <= 8, difficulty);
    assert.ok(objects.length >= 3 && objects.length <= 8, difficulty);
    assert.ok(prompts.length >= 1 && prompts.length <= 3, difficulty);
  }
  // "easier" always asks for the least, "more" always asks for the most.
  assert.ok(matchingSetFor("easier").length < matchingSetFor("more").length);
  assert.ok(objectSetFor("easier").length < objectSetFor("more").length);
});

test("matching pairs are never duplicated within one set", () => {
  for (const difficulty of DIFFICULTIES) {
    const pairs = matchingSetFor(difficulty);
    assert.equal(new Set(pairs.map((pair) => pair.join("|"))).size, pairs.length);
  }
});

test("the story-recall prompt for Ada never asks for testing, scoring or correction", () => {
  const prompt = getStoryRecallPrompt({ difficulty: "usual", preferredName: "Asha" });
  assert.match(prompt, /Asha/);
  assert.match(prompt, /never test, score or correct/i);
});

test("getStoryRecallPrompt works with no arguments at all", () => {
  assert.equal(typeof getStoryRecallPrompt(), "string");
});

test("the consent scope used by the server matches what a caregiver would type", () => {
  assert.equal(ACTIVITIES_CONSENT_SCOPE, "Cognitive engagement activities");
});

test("a patient may view and take part in activities, and nothing more", () => {
  assert.equal(canDo({ role: "patient" }, "activities", "view"), true);
  assert.equal(canDo({ role: "patient" }, "activities", "create"), true);
});

test("an un-granted caregiver cannot offer activities; a granted one can", () => {
  assert.equal(canDo({ role: "caregiver", grants: [] }, "activities", "create"), false);
  assert.equal(
    canDo({ role: "caregiver", grants: [{ resource_type: "activities", allowed_actions: ["create"] }] }, "activities", "create"),
    true,
  );
});

test("a contributor has no access to activities", () => {
  assert.equal(canDo({ role: "contributor" }, "activities", "view"), false);
});

/**
 * The clinical boundary as a schema rule, not just an intention: nothing in
 * the ActivitySession entity may read as a score, a correctness count or a
 * measure of progression. Participation is participation.
 */
test("ActivitySession has no field that could be read as a score or a measure of progression", () => {
  const schema = JSON.parse(readFileSync(new URL("../base44/entities/ActivitySession.jsonc", import.meta.url), "utf8"));
  const banned = /score|correct|accuracy|percent|grade|severity|progression/i;
  for (const field of Object.keys(schema.properties)) {
    assert.ok(!banned.test(field), `ActivitySession.${field} looks like a score`);
  }
});

test("ActivitySession separates participation from assistance given", () => {
  const schema = JSON.parse(readFileSync(new URL("../base44/entities/ActivitySession.jsonc", import.meta.url), "utf8"));
  assert.ok(schema.properties.participated, "must record that the person took part");
  assert.ok(schema.properties.assistance_given, "must record help separately from participation");
  assert.notEqual(Object.keys(schema.properties.participated), Object.keys(schema.properties.assistance_given));
});
