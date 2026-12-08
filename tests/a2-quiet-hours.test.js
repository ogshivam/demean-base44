import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const dispatch = readFileSync(new URL("../src/lib/server/reminder-dispatch.server.js", import.meta.url), "utf8");
const notifier = readFileSync(new URL("../src/lib/server/notify.server.js", import.meta.url), "utf8");

test("scheduled reminders bypass quiet hours while explicit pauses remain", () => {
  // A reminder the caregiver deliberately scheduled must still arrive inside
  // quiet hours - holding back a medicine reminder is the defect, not the
  // courtesy. A pause the person set themselves is different and still holds.
  assert.match(dispatch, /bypassQuietHours:\s*true/);
  assert.match(notifier, /!bypassQuietHours\s*&&\s*inQuietHours/);
  assert.match(notifier, /pref\.enabled\s*===\s*false/);
  assert.match(notifier, /pref\.patient_paused\s*===\s*true/);
});

test("the bypass is opt-in, so nothing else gains it by accident", () => {
  assert.match(notifier, /bypassQuietHours = false/);
});
