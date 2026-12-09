import test from "node:test";
import assert from "node:assert/strict";
import { TRANSCRIPT_LIMIT, addDelta, joinTurns, speakerFor, toolsUnavailable } from "../src/lib/transcript-turns.js";

const deltas = (count) => {
  // A real conversation: alternating sides, each side arriving in small pieces.
  const events = [];
  for (let turn = 0; turn < count; turn += 1) {
    const who = turn % 2 === 0 ? "you" : "ada";
    const word = who === "you" ? `said${turn}` : `replied${turn}`;
    events.push({ who, delta: word.slice(0, 3) }, { who, delta: word.slice(3) });
  }
  return events;
};

const fold = (events) => events.reduce((turns, event) => addDelta(turns, event.who, event.delta), []);

test("a forty-turn conversation keeps forty turns, in order", () => {
  const turns = fold(deltas(40));
  assert.equal(turns.length, 40, "every change of speaker is its own turn");
  assert.equal(turns[0].who, "you");
  assert.equal(turns[0].text, "said0");
  assert.equal(turns[1].who, "ada");
  assert.equal(turns[1].text, "replied1");
  assert.equal(turns[39].text, "replied39");
});

test("the saved transcript interleaves the speakers instead of splitting them in two", () => {
  const text = joinTurns(fold(deltas(6)), { you: "Them", ada: "Ada" });
  const lines = text.split("\n");
  assert.deepEqual(
    lines.map((line) => line.split(":")[0]),
    ["Them", "Ada", "Them", "Ada", "Them", "Ada"],
    "the old shape joined two monologues; a caregiver could not tell who answered what",
  );
});

test("nothing is truncated while the conversation fits", () => {
  const text = joinTurns(fold(deltas(40)));
  assert.ok(text.length <= TRANSCRIPT_LIMIT);
  assert.ok(text.includes("said0"), "the opening of the conversation survives");
  assert.ok(text.includes("replied39"), "and so does the end");
  assert.ok(!text.includes("not included"), "no omission is claimed when nothing was omitted");
});

test("a conversation too long for the server drops the oldest turns and says so", () => {
  const long = Array.from({ length: 400 }, (_, index) => ({
    who: index % 2 === 0 ? "you" : "ada",
    delta: `${"x".repeat(40)}${index}`,
  }));
  const text = joinTurns(fold(long));
  assert.ok(text.length <= TRANSCRIPT_LIMIT, "never longer than the server accepts");
  assert.ok(text.startsWith("(The earlier part"), "the omission is stated, not hidden");
  assert.ok(text.includes("399"), "what was said last is kept");
  assert.ok(!text.includes(`${"x".repeat(40)}0\n`), "the oldest turns are the ones dropped");
  for (const line of text.split("\n").slice(1)) {
    assert.match(line, /^(Them|Ada): /, "a kept line is a whole turn, never half a sentence");
  }
});

test("only the two transcript deltas are speech, and each maps to one speaker", () => {
  assert.equal(speakerFor("session.input_transcript.delta"), "you");
  assert.equal(speakerFor("session.output_transcript.delta"), "ada");
  for (const other of ["error", "session.created", "response.done", "", undefined]) {
    assert.equal(speakerFor(other), "", `${other} is not speech`);
  }
});

test("an empty delta, or one from nobody, changes nothing", () => {
  assert.deepEqual(addDelta([], "you", ""), []);
  assert.deepEqual(addDelta([], "someone", "hello"), []);
  const turns = [{ who: "you", text: "hello" }];
  assert.deepEqual(addDelta(turns, "you", ""), turns);
  assert.deepEqual(addDelta(undefined, "you", "hi"), [{ who: "you", text: "hi" }]);
});

test("a turn that is only whitespace is not offered as a line", () => {
  assert.equal(joinTurns([{ who: "you", text: "   " }]), "");
  assert.equal(joinTurns([]), "");
  assert.equal(joinTurns(undefined), "");
});

test("a session that came up with no tools is recognised, and tolerated", () => {
  // The exact event the live app sent, as the second event of every call. It
  // is identified so the call can ignore it: the session stays up and Ada
  // talks from the records in her opening message. Ending the call here gave
  // the person an error where a conversation would have worked.
  const observed = {
    type: "error",
    event_id: "event_EsubnCGWC85CaJFaqyfuZ",
    error: {
      type: "invalid_request_error",
      code: "responses_validation_failed",
      message:
        "Responses configuration validation failed: Error retrieving tool list from MCP server: 'app'. Http status code: 424 (Failed Dependency)",
    },
  };
  assert.equal(toolsUnavailable(observed), true);
  // A tool list failure under some other code is the same situation.
  assert.equal(toolsUnavailable({ type: "error", error: { code: "x", message: "Error retrieving tool list" } }), true);
  // Other mid-call errors are not fatal: the person can carry on talking.
  assert.equal(toolsUnavailable({ type: "error", error: { code: "server_error", message: "transient" } }), false);
  assert.equal(toolsUnavailable({ type: "session.output_transcript.delta", delta: "hello" }), false);
  assert.equal(toolsUnavailable(null), false);
  assert.equal(toolsUnavailable({ type: "error" }), false, "an error with no detail is not read as a tool failure");
});
