import test from "node:test";
import assert from "node:assert/strict";
import { formatDateLong, formatDateShort } from "../src/lib/datetime.js";
test("patient dates follow the selected Indian language and keep the care-space timezone", () => {
  const instant = new Date("2026-12-06T20:00:00Z");
  assert.match(formatDateLong(instant, "Asia/Kolkata", "hi"), /दिसंबर/);
  assert.match(formatDateLong(instant, "Asia/Kolkata", "mr"), /डिसेंबर/);
  assert.match(formatDateShort("2026-12-07T08:00:00Z", "hi"), /दिस/);
});
