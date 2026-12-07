import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * A9 / A10 regression guard.
 *
 * The patient's spoken answers used to be lost silently: the textarea had no
 * maxLength, the server rejected anything over 800 characters, and neither
 * mutation had an onError, so "Save this" became a permanent no-op with no
 * message. These checks are deliberately source-level — the flow is a React
 * component with a speech-recognition dependency, and the thing worth locking
 * down is that the client bound stays equal to the server bound.
 */

const flow = readFileSync(new URL("../src/components/patient/VoiceCheckInFlow.jsx", import.meta.url), "utf8");
const server = readFileSync(new URL("../src/lib/fns/voice-checkins.js", import.meta.url), "utf8");

test("the client answer limit equals the server's validator", () => {
  const client = flow.match(/const ANSWER_MAX = (\d+)/);
  assert.ok(client, "VoiceCheckInFlow must declare ANSWER_MAX");

  // saveVoiceCheckIn validates: answers: z.array(z.object({ ..., text: z.string().max(N) }))
  const serverMax = server.match(/text:\s*z\.string\(\)\.max\((\d+)\)/);
  assert.ok(serverMax, "voice-checkins.js must bound the answer text");

  assert.equal(
    client[1],
    serverMax[1],
    `client ANSWER_MAX (${client[1]}) must match the server's max (${serverMax[1]}), or long answers are rejected after the patient has spoken them`,
  );
});

test("both answer textareas are bounded", () => {
  const textareas = flow.match(/<Textarea[\s\S]*?\/>/g) || [];
  const answerBoxes = textareas.filter((block) => /setAnswer\(/.test(block));
  assert.equal(answerBoxes.length, 2, "expected the review and question answer textareas");
  for (const box of answerBoxes) {
    assert.match(box, /maxLength=\{ANSWER_MAX\}/, "every answer textarea must carry maxLength");
  }
});

test("a failed save or skip is shown to the patient", () => {
  assert.match(flow, /const saveError = save\.isError \|\| skip\.isError/, "both mutations must feed the error state");
  assert.ok(
    (flow.match(/\{t\("vcSaveFailed"\)\}/g) || []).length >= 3,
    "every step offering save or skip must be able to show the failure",
  );
  assert.match(flow, /role="alert"/, "the failure must be announced, not only drawn");
});

test("dictated text cannot exceed the limit", () => {
  const transcript = flow.match(/onTranscript:[\s\S]*?\}\),/);
  assert.ok(transcript, "onTranscript handler must exist");
  assert.match(
    transcript[0],
    /\.slice\(0, ANSWER_MAX\)/,
    "a long dictation must be clamped as it arrives, not only when typed",
  );
});
