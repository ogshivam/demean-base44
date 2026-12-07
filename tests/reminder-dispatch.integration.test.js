import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === "@/lib/server/access.server") return { url: `data:text/javascript,export const zonedNow = () => ({ date: "2026-12-06", minutes: 600 });`, shortCircuit: true };
  if (specifier === "@/lib/server/notify.server") return { url: `data:text/javascript,export const notifyPerson = (...args) => globalThis.__dispatchNotify(...args);`, shortCircuit: true };
  if (specifier.startsWith("@/")) return nextResolve(new URL(`../src/${specifier.slice(2)}.js`, import.meta.url).href, context);
  return nextResolve(specifier, context);
} });
const { dispatchDueReminders } = await import("../src/lib/server/reminder-dispatch.server.js");

function fixture(result) {
  const reminder = { id: "r1", care_space_id: "s1", active: true, recurrence: "daily", time_of_day: "10:00" };
  const db = {
    CareSpace: { filter: async () => ({ items: [{ id: "s1", patient_user_id: "p1", timezone: "UTC" }] }) },
    Reminder: {
      filter: async () => ({ items: [{ ...reminder }] }),
      get: async () => ({ ...reminder }),
      updateMany: async (filter, update) => {
        if (filter.delivery_claim_token && filter.delivery_claim_token !== reminder.delivery_claim_token) return { updated: 0 };
        Object.assign(reminder, update.$set);
        return { updated: 1 };
      },
    },
  };
  globalThis.__dispatchNotify = async () => result;
  return { reminder, base44: { asServiceRole: { entities: db } } };
}

test("an undelivered reminder stays eligible and records its failure", async () => {
  const { reminder, base44 } = fixture({ sent: 0, reason: "No registered devices." });
  await dispatchDueReminders(base44);
  assert.notEqual(reminder.last_delivered_on, "2026-12-06");
  assert.equal(reminder.last_delivery_outcome, "no_devices");
  assert.equal(reminder.delivery_claim_on, "");
});

test("a provider-accepted reminder is marked delivered", async () => {
  const { reminder, base44 } = fixture({ sent: 1, failed: 0 });
  await dispatchDueReminders(base44);
  assert.equal(reminder.last_delivered_on, "2026-12-06");
  assert.equal(reminder.last_delivery_outcome, "provider_accepted");
});

test("a snoozed reminder is dispatched after a missed scheduler tick", async () => {
  const { reminder, base44 } = fixture({ sent: 1, failed: 0 });
  reminder.snoozed_until = new Date(Date.now() - 30 * 60000).toISOString();
  reminder.last_delivered_on = "2026-12-06";
  await dispatchDueReminders(base44);
  assert.equal(reminder.last_delivery_outcome, "provider_accepted");
  assert.equal(reminder.snoozed_until, "");
});

test("a delayed scheduler still dispatches a reminder within the catch-up window", async () => {
  const { reminder, base44 } = fixture({ sent: 1, failed: 0 });
  reminder.time_of_day = "08:30";
  await dispatchDueReminders(base44);
  assert.equal(reminder.last_delivered_on, "2026-12-06");
});
