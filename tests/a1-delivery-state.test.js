import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("delivery is recorded only when the provider accepts a notification", () => {
  const source = readFileSync(new URL("../src/routes/api/reminders/dispatch.js", import.meta.url), "utf8");
  assert.match(source, /if\s*\(result\?\.sent\s*>\s*0\)\s*\{[\s\S]*?last_delivered_on:\s*now\.date/);
  assert.match(source, /last_delivery_error/);
});
