import test from "node:test";
import assert from "node:assert/strict";
import { idleState, IDLE_LIMIT_MS, IDLE_WARNING_MS, reportVoiceActivity, VOICE_ACTIVITY_EVENT } from "../src/lib/idle-session.js";

test("inactivity warns before expiring and activity restarts the timer", () => {
  const start = 100000;
  assert.equal(idleState(start, start + IDLE_LIMIT_MS - IDLE_WARNING_MS - 1), "active");
  assert.equal(idleState(start, start + IDLE_LIMIT_MS - IDLE_WARNING_MS), "warning");
  assert.equal(idleState(start, start + IDLE_LIMIT_MS), "expired");
  assert.equal(idleState(start + IDLE_LIMIT_MS, start + IDLE_LIMIT_MS), "active");
});

test("only a person's spoken transcript renews activity", () => {
  const target = new EventTarget();
  let count = 0;
  target.addEventListener(VOICE_ACTIVITY_EVENT, () => { count += 1; });
  reportVoiceActivity({ type: "session.output_transcript.delta", delta: "hello" }, target);
  reportVoiceActivity({ type: "session.input_transcript.delta", delta: "" }, target);
  assert.equal(count, 0);
  reportVoiceActivity({ type: "session.input_transcript.delta", delta: "hello" }, target);
  assert.equal(count, 1);
});
