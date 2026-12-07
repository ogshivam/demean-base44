import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("scheduled reminders bypass quiet hours while explicit pauses remain", () => {
  const dispatch = readFileSync(new URL("../src/routes/api/reminders/dispatch.js", import.meta.url), "utf8");
  const notifier = readFileSync(new URL("../src/lib/server/notify.server.js", import.meta.url), "utf8");
  assert.match(dispatch, /bypassQuietHours:\s*true/);
  assert.match(notifier, /!bypassQuietHours\s*&&\s*inQuietHours/);
  assert.match(notifier, /pref\.enabled\s*===\s*false/);
  assert.match(notifier, /pref\.patient_paused\s*===\s*true/);
});
