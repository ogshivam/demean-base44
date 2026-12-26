import test from "node:test";
import assert from "node:assert/strict";
import { canAcknowledgeAt } from "../src/lib/recurrence.js";

test("a future or malformed reminder cannot be acknowledged", () => {
  assert.equal(canAcknowledgeAt("20:00", 20), false);
  // Up to 45 minutes early is allowed: that is when Today lists it under "Now".
  assert.equal(canAcknowledgeAt("08:00", 434), false);
  assert.equal(canAcknowledgeAt("08:00", 435), true);
  assert.equal(canAcknowledgeAt("08:00", 479), true);
  assert.equal(canAcknowledgeAt("08:00", 480), true);
  assert.equal(canAcknowledgeAt("08:00", 481), true);
  assert.equal(canAcknowledgeAt("bad", 481), false);
});
