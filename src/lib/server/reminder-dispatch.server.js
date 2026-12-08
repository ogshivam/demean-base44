import { zonedNow } from "@/lib/server/access.server";
import { notifyPerson } from "@/lib/server/notify.server";
import { reminderDue } from "@/lib/reminder-due";
import { entityPages } from "@/lib/entity-pages";
import { patientUserId } from "@/lib/server/patient.server";

// A single-record conditional claim limits overlapping scheduler runs.
// If a worker dies, another can take over after three minutes. Provider
// delivery can still be repeated if the worker dies after sending.
export async function dispatchDueReminders(base44) {
  const db = base44.asServiceRole.entities;
  let considered = 0;
  let sent = 0;
  let failed = 0;
  for await (const space of entityPages(db.CareSpace, {})) {
    if (space.status === "archived") continue;
    // Not `space.patient_user_id`: that field is never written by this app, so
    // reading it alone skips a care space that has an active patient.
    const patient = await patientUserId(db, space);
    if (!patient) continue;
    const now = zonedNow(space.timezone || "UTC");
    for await (const reminder of entityPages(db.Reminder, { care_space_id: space.id, active: true, archived: { $ne: true } })) {
      if (!reminderDue(reminder, now)) continue;
      considered += 1;
      const token = crypto.randomUUID();
      const claimedAt = new Date().toISOString();
      const stale = new Date(Date.now() - 180000).toISOString();
      const occurrence = reminder.snoozed_until ? `${now.date}:${reminder.snoozed_until}` : now.date;
      const eligibility = reminder.snoozed_until ? { snoozed_until: reminder.snoozed_until } : { last_delivered_on: { $ne: now.date } };
      const update = { $set: { delivery_claim_on: occurrence, delivery_claim_at: claimedAt, delivery_claim_token: token } };
      let claim = await db.Reminder.updateMany({ id: reminder.id, ...eligibility, delivery_claim_on: { $ne: occurrence } }, update);
      if (!claim?.updated) claim = await db.Reminder.updateMany({ id: reminder.id, ...eligibility, delivery_claim_on: occurrence, delivery_claim_at: { $lt: stale } }, update);
      if (!claim?.updated) continue;
      try {
        const current = await db.Reminder.get(reminder.id);
        if (!reminderDue(current, now)) {
          await db.Reminder.updateMany({ id: reminder.id, delivery_claim_token: token }, { $set: { delivery_claim_on: "" } });
          continue;
        }
        const result = await notifyPerson(base44, {
          careSpaceId: space.id, timeZone: space.timezone || "UTC", userId: patient,
          kind: "routine", title: "A gentle reminder", body: "Something for today is ready when you are.",
          url: "/patient/today", relatedId: reminder.id,
          // A2: a reminder the caregiver deliberately scheduled must still
          // arrive inside quiet hours. Quiet hours are for ambient
          // notifications; silently holding back a medicine reminder is the
          // defect, not the courtesy. The preview stays generic either way.
          bypassQuietHours: true,
        });
        if (result.failed > 0) throw new Error("Notification delivery failed");
        const outcome = result.sent > 0 ? "provider_accepted" : result.reason === "No registered devices." ? "no_devices" : "suppressed";
        const completedFilter = { id: reminder.id, delivery_claim_token: token, ...(current.snoozed_until ? { snoozed_until: current.snoozed_until } : {}) };
        await db.Reminder.updateMany(completedFilter, { $set: { last_delivered_on: now.date, last_delivery_outcome: outcome, last_delivery_outcome_on: now.date, ...(current.snoozed_until ? { snoozed_until: "" } : {}) } });
        if (result.sent) sent += 1;
      } catch {
        failed += 1;
        await db.Reminder.updateMany({ id: reminder.id, delivery_claim_token: token }, { $set: { delivery_claim_on: "", last_delivery_outcome: "failed", last_delivery_outcome_on: now.date } }).catch(() => {});
      }
    }
  }
  return { ok: true, considered, sent, failed };
}
