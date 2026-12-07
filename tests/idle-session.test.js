import test from "node:test";
import assert from "node:assert/strict";
import { idleState, IDLE_LIMIT_MS, IDLE_WARNING_MS } from "../src/lib/idle-session.js";

test("inactivity warns before expiring and activity restarts the timer", () => {
  const start = 100000;
  assert.equal(idleState(start, start + IDLE_LIMIT_MS - IDLE_WARNING_MS - 1), "active");
  assert.equal(idleState(start, start + IDLE_LIMIT_MS - IDLE_WARNING_MS), "warning");
  assert.equal(idleState(start, start + IDLE_LIMIT_MS), "expired");
  assert.equal(idleState(start + IDLE_LIMIT_MS, start + IDLE_LIMIT_MS), "active");
});
