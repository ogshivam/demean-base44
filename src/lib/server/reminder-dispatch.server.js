import { zonedNow } from "@/lib/server/access.server";
import { notifyPerson } from "@/lib/server/notify.server";
import { reminderDue, reminderNeedsFollowUp } from "@/lib/reminder-due";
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
  let followedUp = 0;
  for await (const space of entityPages(db.CareSpace, {})) {
    if (space.status === "archived") continue;
    // Not `space.patient_user_id`: that field is never written by this app, so
    // reading it alone skips a care space that has an active patient.
    const patient = await patientUserId(db, space);
    if (!patient) continue;
    const now = zonedNow(space.timezone || "UTC");
    let carers = null;
    for await (const reminder of entityPages(db.Reminder, { care_space_id: space.id, active: true, archived: { $ne: true } })) {
      if (reminderNeedsFollowUp(reminder, now)) {
        carers ??= await followUpRecipients(db, space.id);
        followedUp += await followUp(base44, space, reminder, now, carers);
      }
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
  return { ok: true, considered, sent, failed, followed_up: followedUp };
}

/** Owners, and caregivers who have been given the reminders, with an account to notify. */
async function followUpRecipients(db, careSpaceId) {
  const [members, grants] = await Promise.all([
    db.Member.filter({ care_space_id: careSpaceId, status: "active" }),
    db.PermissionGrant.filter({ care_space_id: careSpaceId, archived: { $ne: true } }),
  ]);
  return members.filter((member) => {
    if (!member.user_id || member.role === "patient") return false;
    if (member.role === "owner") return true;
    const grant = grants.find((item) => item.member_id === member.id && item.resource_type === "reminders");
    return !!grant && (grant.allowed_actions || []).includes("view");
  });
}

/**
 * Tells each carer, once per reminder per day, that it has not been marked
 * done. `deduplicate` keys on the related id, which carries the date, so the
 * five-minute schedule cannot repeat it and tomorrow's occurrence is its own.
 * Each carer's own quiet hours and switched-off kinds are respected. The words
 * name neither the reminder nor the person: a lock screen is not private.
 * A failure here never fails the run that delivers reminders.
 */
async function followUp(base44, space, reminder, now, carers) {
  let told = 0;
  for (const carer of carers) {
    const result = await notifyPerson(base44, {
      careSpaceId: space.id, timeZone: space.timezone || "UTC", userId: carer.user_id,
      kind: "followup", title: "A reminder has not been marked done",
      body: `Something planned for ${reminder.time_of_day} has not been marked done yet. That does not mean it was missed. Open Demean to see it.`,
      url: "/caregiver/dashboard", relatedId: `${reminder.id}:${now.date}:unconfirmed`, deduplicate: true,
    }).catch(() => null);
    if (result?.notice) told += 1;
  }
  return told;
}
