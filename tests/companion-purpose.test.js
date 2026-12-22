import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CALL_PURPOSES, inferCallPurpose, purposeContextLine } from "../src/lib/companion-persona.js";

// --- A1: why a conversation is happening, inferred, never chosen from a menu ---

test("no question yet reads as morning orientation early in the day, chat otherwise", () => {
  assert.equal(inferCallPurpose({ hour: 7 }), "morning");
  assert.equal(inferCallPurpose({ hour: 4 }), "morning");
  assert.equal(inferCallPurpose({ hour: 10 }), "morning");
  assert.equal(inferCallPurpose({ hour: 11 }), "chat");
  assert.equal(inferCallPurpose({ hour: 15 }), "chat");
  assert.equal(inferCallPurpose({ hour: 23 }), "chat");
  assert.equal(inferCallPurpose({}), "chat", "no hour at all is never guessed at");
});

test("a question about a memory reads as memory exploration", () => {
  assert.equal(inferCallPurpose({ openingQuestion: "Tell me about my wedding" }), "memory");
  assert.equal(inferCallPurpose({ openingQuestion: "Who is Meera?" }), "memory");
});

test("a question about health or how they feel reads as a wellbeing check-in", () => {
  assert.equal(inferCallPurpose({ openingQuestion: "Am I allergic to anything?" }), "wellbeing");
  assert.equal(inferCallPurpose({ openingQuestion: "मेरी तबीयत कैसी है?" }), "wellbeing");
});

test("asking for family or to be heard reads as a request for caregiver help", () => {
  assert.equal(inferCallPurpose({ openingQuestion: "I need someone to talk to" }), "caregiver_help");
  assert.equal(inferCallPurpose({ openingQuestion: "मुझे मदद चाहिए" }), "caregiver_help");
});

test("asking for something to do together reads as a guided activity", () => {
  assert.equal(inferCallPurpose({ openingQuestion: "Can we play a game?" }), "activity");
  assert.equal(inferCallPurpose({ openingQuestion: "Sing me a song" }), "activity");
});

test("an ordinary question that matches nothing special is ordinary chat", () => {
  assert.equal(inferCallPurpose({ openingQuestion: "hm" }), "chat");
});

test("every purpose produces a plain opening-context sentence, never a thrown error", () => {
  for (const purpose of CALL_PURPOSES) {
    assert.equal(typeof purposeContextLine(purpose), "string");
  }
});

test("an unknown or missing purpose adds nothing to the opening context", () => {
  assert.equal(purposeContextLine("made_up"), "");
  assert.equal(purposeContextLine(undefined), "");
  assert.equal(purposeContextLine("chat"), "", "ordinary chat needs no extra line");
});

test("every purpose the function can return is a purpose the entity declares", () => {
  const entity = JSON.parse(readFileSync(new URL("../base44/entities/AgentSession.jsonc", import.meta.url), "utf8"));
  assert.deepEqual(entity.properties.purpose.enum, CALL_PURPOSES);
  // Optional and backward compatible: a session written before this shipped
  // has no purpose at all, and that must still be a valid row.
  assert.ok(!entity.required.includes("purpose"));
});
