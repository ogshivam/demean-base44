import test from "node:test";
import assert from "node:assert/strict";
import { formatMessage } from "../src/lib/message-format.js";
test("named translation placeholders preserve names, numbers and missing values", () => {
  assert.equal(formatMessage("Hello {{name}}, you have {{count}} reminders.", { name: "आशा", count: 2 }), "Hello आशा, you have 2 reminders.");
  assert.equal(formatMessage("{{missing}}", {}), "{{missing}}");
});
