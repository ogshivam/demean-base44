import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { audit, fail, notifyMembers, requireMember, zonedNow } from "@/lib/server/access.server";
import { notifyPerson } from "@/lib/server/notify.server";
import { createReminderOnce } from "@/lib/server/reminder-creation.server";
import { claimReminderRequest, completeReminderRequest } from "@/lib/server/reminder-request-claim.server";
import { canAcknowledgeAt, isDateString, isSnoozed, reminderState } from "@/lib/recurrence";

const reminderSchema = z.object({
  id: z.string().max(80).optional(),
  request_id: z.string().uuid().optional(),
  reminder_request_id: z.string().min(1).max(80).optional(),
  title: z.string().min(1).max(120),
  note: z.string().max(500).optional(),
  time_of_day: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  recurrence: z.enum(["once", "daily", "weekly", "monthly", "custom"]),
  weekday: z.number().int().min(0).max(6).optional(),
  // 0 is how "not a monthly reminder" travels back through an edit.
  month_day: z.number().int().min(0).max(31).optional(),
  interval_unit: z.enum(["days", "weeks", "months"]).optional(),
  interval_count: z.number().int().min(1).max(365).optional(),
  date: z.string().max(10).optional(),
  end_date: z.string().max(10).optional(),
  priority: z.enum(["low", "normal", "high"]),
  requires_ack: z.boolean(),
  active: z.boolean(),
});

const shape = (reminder, now) => ({
  id: reminder.id,
  title: reminder.title,
  note: reminder.note || "",
  time_of_day: reminder.time_of_day,
  recurrence: reminder.recurrence || "daily",
  weekday: reminder.weekday ?? 1,
  month_day: reminder.month_day || 0,
  interval_unit: reminder.interval_unit || "days",
  interval_count: reminder.interval_count || 1,
  date: reminder.date || "",
  end_date: reminder.end_date || "",
  priority: reminder.priority || "normal",
  requires_ack: reminder.requires_ack !== false,
  active: reminder.active !== false,
  created_by_name: reminder.created_by_name || "",
  snoozed_until: reminder.snoozed_until || "",
  dismissed_on: reminder.dismissed_on || "",
  delivered_today: !!now && reminder.last_delivered_on === now.date,
  acknowledged_today: !!now && reminder.last_acknowledged_on === now.date,
  dismissed_today: !!now && reminder.dismissed_on === now.date,
  snoozed: isSnoozed(reminder),
  state: reminderState(reminder, now?.date),
});

export const listReminders = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "reminders", "view");
    const now = zonedNow(access.space.timezone || "UTC");
    const page = await base44.asServiceRole.entities.Reminder.filter(
      { care_space_id: access.space.id, archived: { $ne: true } },
      { sort: "time_of_day", limit: 200 },
    );
    return {
      today: now.date,
      can_create: access.can("reminders", "create"),
      can_edit: access.can("reminders", "edit"),
      can_delete: access.can("reminders", "delete"),
      can_acknowledge: access.can("reminders", "acknowledge"),
      items: (page.items || []).map((reminder) => shape(reminder, now)),
    };
  });

export const saveReminder = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(reminderSchema)
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const db = base44.asServiceRole.entities;

    // A one-off needs the day it happens; a custom repeat needs a day to count
    // from, so "every second Sunday" has a Sunday to start on.
    const dated = data.recurrence === "once" || data.recurrence === "custom";
    if (dated && !isDateString(data.date)) {
      throw fail(
        400,
        data.recurrence === "once"
          ? "A one-off reminder needs a date."
          : "A repeating reminder needs a date to start from.",
      );
    }
    if (data.recurrence === "custom" && !data.interval_count) {
      throw fail(400, "Say how many days, weeks or months apart it should repeat.");
    }

    const payload = {
      title: data.title,
      note: data.note || "",
      time_of_day: data.time_of_day,
      recurrence: data.recurrence,
      weekday: data.weekday ?? 1,
      month_day: data.recurrence === "monthly" ? data.month_day ?? 1 : 0,
      interval_unit: data.recurrence === "custom" ? data.interval_unit || "days" : "days",
      interval_count: data.recurrence === "custom" ? data.interval_count || 1 : 1,
      date: dated ? data.date || "" : "",
      priority: data.priority,
      requires_ack: data.requires_ack,
      active: data.active,
    };

    // A one-off already has its day; an end date on it would mean nothing.
    // The field is only sent when it carries something, or when it has to
    // overwrite an end date the reminder already had. An app whose Reminder
    // entity has not been given end_date yet therefore goes on saving every
    // reminder exactly as before, and only a caregiver who actually sets a
    // last day can run into the missing property.
    const endDate = data.recurrence === "once" ? "" : data.end_date || "";

    // A one-off dated before today can never occur: occursOn is false for
    // every future day, so it would sit in the list looking active and never
    // fire. A custom repeat is exempt - a past date is a legitimate anchor to
    // count forward from.
    //
    // An end date gets the same treatment, and for the same reason: a repeat
    // that stops before it starts, or before today, is a reminder that never
    // fires. A reminder with no end date repeats for good, which is what every
    // reminder created before this field existed means.
    //
    // A paused reminder is checked too. Skipping the check while paused let a
    // date that can never come round be saved quietly, and the reminder then
    // looked ordinary when somebody switched it back on months later - the
    // defect this guard exists to prevent, just deferred. Found by saving a
    // paused reminder with an end date in 2020 and watching it succeed.
    const rejectIfPast = (timezone) => {
      const { date: todayDate } = zonedNow(timezone || "UTC");
      if (data.recurrence === "once" && payload.date && payload.date < todayDate) {
        throw fail(400, `That date has already passed, so this reminder would never come round. Today is ${todayDate}.`);
      }
      if (!endDate) return;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
        throw fail(400, "The end date needs to be a real date, written as YYYY-MM-DD.");
      }
      if (endDate < todayDate) {
        throw fail(400, `That end date has already passed, so this reminder would never come round. Today is ${todayDate}.`);
      }
      if (payload.date && endDate < payload.date) {
        throw fail(400, `This reminder would stop on ${endDate}, before it starts on ${payload.date}.`);
      }
    };

    if (data.id) {
      const access = await requireMember(base44, context.user, "reminders", "edit");
      const existing = await db.Reminder.get(data.id).catch(() => null);
      if (!existing || existing.care_space_id !== access.space.id) throw fail(404, "That reminder could not be found.");
      rejectIfPast(access.space.timezone);
      if (endDate || existing.end_date) payload.end_date = endDate;
      const scheduleChanged = ["time_of_day", "recurrence", "weekday", "month_day", "interval_unit", "interval_count", "date", "end_date"]
        // end_date is left off the payload entirely when neither side has one,
        // so both sides fall back to "" rather than comparing "" to undefined.
        .some((key) => (existing[key] ?? ({ recurrence: "daily", weekday: 1, month_day: 0, interval_unit: "days", interval_count: 1, date: "", end_date: "" })[key]) !== (payload[key] ?? ""));
      if (scheduleChanged) Object.assign(payload, {
        last_delivered_on: "", last_acknowledged_on: "", last_acknowledged_at: "", snoozed_until: "", dismissed_on: "",
      });
      await db.Reminder.update(existing.id, payload);
      await audit(base44, access, {
        action: "reminder.updated",
        resource_type: "reminder",
        resource_id: existing.id,
        summary: `Reminder updated: ${data.title}`,
      });
      return { id: existing.id };
    }

    const access = await requireMember(base44, context.user, "reminders", "create");
    rejectIfPast(access.space.timezone);
    if (endDate) payload.end_date = endDate;

    const previousId = await claimReminderRequest(db, access, context.user, data.reminder_request_id, data.request_id);
    if (previousId) return { id: previousId, reused: true };

    // At most one reminder per request id. The telling of it (audit and
    // notification) is claimed separately, so a create that succeeded while
    // its notification failed is completed by the next attempt instead of
    // being duplicated. See reminder-creation.server.js for why this is
    // convergence and not a unique index.
    const created = await createReminderOnce({
      db,
      access,
      userId: context.user.id,
      payload,
      requestId: data.request_id,
      record: {
        created_by_name: access.member.full_name || access.member.email || "",
        last_delivered_on: "",
        last_acknowledged_on: "",
        last_acknowledged_at: "",
      },
      notice: async (reminder) => {
        await audit(base44, access, {
          action: "reminder.created",
          resource_type: "reminder",
          resource_id: reminder.id,
          summary: `Reminder created: ${data.title}`,
        });
        const delivery = await notifyPerson(base44, {
          careSpaceId: access.space.id,
          timeZone: access.space.timezone || "UTC",
          userId: access.space.patient_user_id,
          kind: "routine",
          title: "Demean",
          body: "A reminder has been added. Open Demean to see it.",
          relatedId: reminder.id,
          url: "/patient/today",
          deduplicate: true,
        });
        if (delivery.failed > 0) throw new Error("Reminder notification delivery failed.");
      },
    });

    await completeReminderRequest(db, data.reminder_request_id, context.user.id, created.id);
    return { id: created.id, reused: created.reused, notice_pending: !created.settled };
  });

export const deleteReminder = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ reminder_id: z.string().min(1).max(80), reason: z.string().max(200).optional() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "reminders", "delete");
    const db = base44.asServiceRole.entities;
    const reminder = await db.Reminder.get(data.reminder_id).catch(() => null);
    if (!reminder || reminder.care_space_id !== access.space.id) throw fail(404, "That reminder could not be found.");
    // Archived, not deleted: it stops being delivered but its history remains.
    await db.Reminder.update(reminder.id, {
      active: false,
      archived: true,
      archived_at: new Date().toISOString(),
      archived_by_name: access.member.full_name || access.member.email || "",
      archive_reason: data.reason || "",
    });
    await audit(base44, access, {
      action: "reminder.archived",
      resource_type: "reminder",
      resource_id: reminder.id,
      summary: `Reminder archived: ${reminder.title}`,
    });
    return { ok: true };
  });

/**
 * Acknowledging says "this was seen and done" — it is never treated as proof
 * that the activity happened, and it never triggers any inference about health.
 */
export const acknowledgeReminder = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ reminder_id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "reminders", "acknowledge");
    const db = base44.asServiceRole.entities;
    const reminder = await db.Reminder.get(data.reminder_id).catch(() => null);
    if (!reminder || reminder.care_space_id !== access.space.id) throw fail(404, "That reminder could not be found.");

    const now = zonedNow(access.space.timezone || "UTC");
    if (!canAcknowledgeAt(reminder.time_of_day, now.minutes)) throw fail(400, "This reminder is not due yet.");

    // Already settled today. The write is idempotent but notifyMembers is not,
    // so returning early keeps the family from getting "marked done" again
    // every time the patient taps, or when a caregiver marks the same item.
    if (reminder.last_acknowledged_on === now.date) {
      return { ok: true, acknowledged_on: now.date };
    }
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

    return { ok: true, acknowledged_on: now.date };
  });

/**
 * "Later." The reminder stays in the care space and comes back once the time
 * passes — nothing is cancelled, and nothing is marked as done.
 */
export const snoozeReminder = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      reminder_id: z.string().min(1).max(80),
      minutes: z.number().int().min(5).max(1440),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "reminders", "acknowledge");
    const db = base44.asServiceRole.entities;
    const reminder = await db.Reminder.get(data.reminder_id).catch(() => null);
    if (!reminder || reminder.care_space_id !== access.space.id) throw fail(404, "That reminder could not be found.");

    const until = new Date(Date.now() + data.minutes * 60000).toISOString();
    await db.Reminder.update(reminder.id, { snoozed_until: until, dismissed_on: "" });

    await audit(base44, access, {
      action: "reminder.snoozed",
      resource_type: "reminder",
      resource_id: reminder.id,
      summary: `${reminder.title} put off for ${data.minutes} minutes`,
    });
    return { ok: true, snoozed_until: until };
  });

/**
 * "Not today." Only today's occurrence is put aside: a repeating reminder comes
 * back on its next day, and its history is untouched.
 */
export const dismissReminder = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ reminder_id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "reminders", "acknowledge");
    const db = base44.asServiceRole.entities;
    const reminder = await db.Reminder.get(data.reminder_id).catch(() => null);
    if (!reminder || reminder.care_space_id !== access.space.id) throw fail(404, "That reminder could not be found.");

    const now = zonedNow(access.space.timezone || "UTC");
    await db.Reminder.update(reminder.id, { dismissed_on: now.date, snoozed_until: "" });

    await audit(base44, access, {
      action: "reminder.dismissed",
      resource_type: "reminder",
      resource_id: reminder.id,
      summary: `${reminder.title} dismissed for ${now.date}`,
    });
    return { ok: true, dismissed_on: now.date };
  });
