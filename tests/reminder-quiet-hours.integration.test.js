import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === "@/lib/server/push.server") return { url: `data:text/javascript,export const notifyUserDevices = async () => ({sent: 1, failed: 0});`, shortCircuit: true };
  return nextResolve(specifier, context);
} });
const { notifyPerson } = await import("../src/lib/server/notify.server.js");
function base44(preference) {
  return { asServiceRole: { entities: { NotificationPreference: { filter: async () => ({ items: [preference] }) }, Notification: { create: async () => ({ id: "n1" }) } } } };
}
const args = { careSpaceId: "s", userId: "p", timeZone: "UTC", kind: "routine", title: "Reminder", body: "Ready", bypassQuietHours: true };
test("a scheduled reminder can be delivered during quiet hours", async () => {
  const result = await notifyPerson(base44({ quiet_start: "00:00", quiet_end: "23:59" }), args);
  assert.equal(result.sent, 1);
});
test("explicitly paused notifications remain paused", async () => {
  const result = await notifyPerson(base44({ enabled: false, quiet_start: "00:00", quiet_end: "23:59" }), args);
  assert.equal(result.sent, 0);
});
test("retries for one reminder occurrence do not duplicate the in-app notification", async () => {
  const records = [];
  const app = base44({});
  app.asServiceRole.entities.Notification = {
    filter: async (query) => ({ items: records.filter((record) => record.occurrence_key === query.occurrence_key) }),
    create: async (record) => { records.push(record); },
  };
  await notifyPerson(app, { ...args, relatedId: "r", occurrenceKey: "2026-12-06" });
  await notifyPerson(app, { ...args, relatedId: "r", occurrenceKey: "2026-12-06" });
  await notifyPerson(app, { ...args, relatedId: "r", occurrenceKey: "2026-12-07" });
  assert.equal(records.length, 2);
});
