import { audit, notifyMembers, zonedNow } from "@/lib/server/access.server";
import { canAcknowledgeAt } from "@/lib/recurrence";
import { pickRoutineLog } from "@/lib/routine-log-pick";

/**
 * "I've done this", in one place.
 *
 * Three callers now mark something done: the patient's Today screen, the
 * caregiver's, and the spoken companion. They must agree on every rule - the
 * due-time window, the idempotency, who gets told - so the rules live here and
 * each caller only decides whether it may ask.
 *
 * Permission is the caller's job. These helpers take an `access` that has
 * already been resolved from the signed-in person's own membership, and they
 * never read a care-space id from a request.
 */

/** The one winning log for a routine today, tidying a race that already happened. */
export async function routineLogFor(db, access, routineId, date) {
  const rows = await db.RoutineLog.filter({ care_space_id: access.space.id, routine_id: routineId, on_date: date });
  const winner = pickRoutineLog(rows);
  // Self-heal a race that already happened, so "done" stops flipping between
  // reloads. Best effort: losing the cleanup must not fail the user's tap.
  if (rows && rows.length > 1) {
    await Promise.all(
      rows.filter((row) => row.id !== winner.id).map((row) => db.RoutineLog.delete(row.id).catch(() => {})),
    );
  }
  return winner;
}

/**
 * Mark a reminder done for today.
 *
 * Returns a status rather than throwing, so the companion can say something
 * true about each outcome and the server functions can map it to their own
 * error. `not_due` and `already_done` write nothing at all.
 */
export async function markReminderDone(base44, access, db, reminder) {
  const now = zonedNow(access.space.timezone || "UTC");
  if (!canAcknowledgeAt(reminder.time_of_day, now.minutes)) return { status: "not_due", date: now.date };

  // Already settled today. The write is idempotent but notifyMembers is not,
  // so returning early keeps the family from getting "marked done" again
  // every time the patient taps, or when a caregiver marks the same item.
  if (reminder.last_acknowledged_on === now.date) return { status: "already_done", date: now.date };

  // Marking it done settles today's occurrence: a pending "later" or "not
  // today" no longer applies to something already finished.
  await db.Reminder.update(reminder.id, {
    last_acknowledged_on: now.date,
    last_acknowledged_at: new Date().toISOString(),
    snoozed_until: "",
    dismissed_on: "",
  });

  await audit(base44, access, {
    action: "reminder.acknowledged",
    resource_type: "reminder",
    resource_id: reminder.id,
    summary: `${reminder.title} marked as done`,
  });
  await notifyMembers(base44, access, {
    resource: "reminders",
    action: "view",
    title: "A reminder was marked done",
    body: `${reminder.title} was marked done at ${reminder.time_of_day}.`,
    kind: "reminder_acknowledged",
    related_id: reminder.id,
  });

  return { status: "done", date: now.date };
}

/** Mark a routine done for today. Tomorrow starts fresh. */
export async function markRoutineDone(base44, access, db, routine, options = {}) {
  const date = zonedNow(access.space.timezone || "UTC").date;
  const existing = await routineLogFor(db, access, routine.id, date);
  if (existing?.status === "done") return { status: "already_done", date };

  const payload = {
    status: "done",
    done_at: new Date().toISOString(),
    snoozed_until: "",
    member_id: access.member.id,
    created_by_name: access.member.full_name || access.member.email || "",
    // Guided mode's explicit completion confirmation records how much help was
    // needed and how the "done" was reached, without changing what `status`
    // means to every reader that already exists.
    ...(options.assistance_level ? { assistance_level: options.assistance_level } : {}),
    completion_source: options.completion_source || "self",
  };

  if (existing) await db.RoutineLog.update(existing.id, payload);
  else await db.RoutineLog.create({ care_space_id: access.space.id, routine_id: routine.id, on_date: date, ...payload });

  await audit(base44, access, {
    action: "routine.completed",
    resource_type: "routine",
    resource_id: routine.id,
    summary: `${routine.name} marked as done`,
  });

  return { status: "done", date };
}

/**
 * Guided mode's "which step am I on" — written as the person moves through a
 * routine, before they confirm it finished. It never writes `status`, so a
 * pause mid-routine can never be mistaken for a completion, and resuming
 * later reads the same row back.
 */
export async function saveRoutineProgress(access, db, routine, step) {
  const date = zonedNow(access.space.timezone || "UTC").date;
  const existing = await routineLogFor(db, access, routine.id, date);
  if (existing?.status === "done") return { status: "already_done", date };

  const payload = { current_step: step };
  if (existing) await db.RoutineLog.update(existing.id, payload);
  else {
    await db.RoutineLog.create({
      care_space_id: access.space.id,
      routine_id: routine.id,
      on_date: date,
      // `in_progress`, never `snoozed` — engagement.js and trends.js read
      // `snoozed` as "put off" and `done` as the only completion; a third,
      // unrecognised value is ignored by both rather than miscounted as
      // either. See base44/entities/RoutineLog.jsonc.
      status: "in_progress",
      member_id: access.member.id,
      created_by_name: access.member.full_name || access.member.email || "",
      ...payload,
    });
  }
  return { status: "in_progress", date, current_step: step };
}
