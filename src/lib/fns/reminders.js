import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { audit, fail, notifyMembers, requireMember, zonedNow } from "@/lib/server/access.server";
import { notifyUserDevices } from "@/lib/server/push.server";

const reminderSchema = z.object({
  id: z.string().max(80).optional(),
  title: z.string().min(1).max(120),
  note: z.string().max(500).optional(),
  time_of_day: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  recurrence: z.enum(["once", "daily", "weekly"]),
  weekday: z.number().int().min(0).max(6).optional(),
  date: z.string().max(10).optional(),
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
  date: reminder.date || "",
  priority: reminder.priority || "normal",
  requires_ack: reminder.requires_ack !== false,
  active: reminder.active !== false,
  created_by_name: reminder.created_by_name || "",
  acknowledged_today: !!now && reminder.last_acknowledged_on === now.date,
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

    if (data.recurrence === "once" && !/^\d{4}-\d{2}-\d{2}$/.test(data.date || "")) {
      throw fail(400, "A one-off reminder needs a date.");
    }

    const payload = {
      title: data.title,
      note: data.note || "",
      time_of_day: data.time_of_day,
      recurrence: data.recurrence,
      weekday: data.recurrence === "weekly" ? data.weekday ?? 1 : data.weekday ?? 1,
      date: data.recurrence === "once" ? data.date || "" : "",
      priority: data.priority,
      requires_ack: data.requires_ack,
      active: data.active,
    };

    if (data.id) {
      const access = await requireMember(base44, context.user, "reminders", "edit");
      const existing = await db.Reminder.get(data.id).catch(() => null);
      if (!existing || existing.care_space_id !== access.space.id) throw fail(404, "That reminder could not be found.");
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
    const reminder = await db.Reminder.create({
      ...payload,
      care_space_id: access.space.id,
      created_by_name: access.member.full_name || access.member.email || "",
      last_delivered_on: "",
      last_acknowledged_on: "",
      last_acknowledged_at: "",
    });
    await audit(base44, access, {
      action: "reminder.created",
      resource_type: "reminder",
      resource_id: reminder.id,
      summary: `Reminder created: ${data.title}`,
    });
    await notifyUserDevices(base44, access.space.id, access.space.patient_user_id, {
      title: data.title,
      body: `Added for ${data.time_of_day}${data.note ? ` — ${data.note}` : ""}`,
      tag: `reminder-${reminder.id}`,
      url: "/patient/today",
    });
    return { id: reminder.id };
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
    await db.Reminder.update(reminder.id, {
      last_acknowledged_on: now.date,
      last_acknowledged_at: new Date().toISOString(),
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