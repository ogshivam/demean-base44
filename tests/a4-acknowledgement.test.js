import test from "node:test";
import assert from "node:assert/strict";
import { canAcknowledgeAt } from "../src/lib/recurrence.js";

test("a future or malformed reminder cannot be acknowledged", () => {
  assert.equal(canAcknowledgeAt("20:00", 20), false);
  assert.equal(canAcknowledgeAt("08:00", 479), false);
  assert.equal(canAcknowledgeAt("08:00", 480), true);
  assert.equal(canAcknowledgeAt("08:00", 481), true);
  assert.equal(canAcknowledgeAt("bad", 481), false);
});
