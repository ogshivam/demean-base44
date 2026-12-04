import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { audit, fail, requireOwner } from "@/lib/server/access.server";

/**
 * Archiving is the only removal path in Demean. Nothing here deletes a record:
 * restore clears the archive flags and writes a new audit event, so the history
 * of an archive and its reversal both stay on the record.
 */

export const listArchived = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireOwner(base44, context.user);
    const db = base44.asServiceRole.entities;

    const [memories, reminders] = await Promise.all([
      db.Memory.filter({ care_space_id: access.space.id, archived: true }, { sort: "-archived_at", limit: 100 }),
      db.Reminder.filter({ care_space_id: access.space.id, archived: true }, { sort: "-archived_at", limit: 100 }),
    ]);

    return {
      memories: (memories.items || []).map((memory) => ({
        id: memory.id,
        title: memory.title,
        archived_at: memory.archived_at || "",
        archived_by_name: memory.archived_by_name || "",
        archive_reason: memory.archive_reason || "",
        created_by_name: memory.created_by_name || "",
        created_date: memory.created_date || "",
      })),
      reminders: (reminders.items || []).map((reminder) => ({
        id: reminder.id,
        title: reminder.title,
        time_of_day: reminder.time_of_day || "",
        archived_at: reminder.archived_at || "",
        archived_by_name: reminder.archived_by_name || "",
        archive_reason: reminder.archive_reason || "",
        created_by_name: reminder.created_by_name || "",
        created_date: reminder.created_date || "",
      })),
    };
  });

export const restoreMemory = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ memory_id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireOwner(base44, context.user);
    const db = base44.asServiceRole.entities;
    const memory = await db.Memory.get(data.memory_id).catch(() => null);
    if (!memory || memory.care_space_id !== access.space.id) throw fail(404, "That memory could not be found.");

    // Only assets archived together with the memory come back. An asset removed
    // on its own earlier stays archived: restoring a parent never resurrects it.
    // The query changes the same field it filters on, so a repeat never re-matches.
    await db.MemoryAsset.updateMany(
      { memory_id: memory.id, archived_with_parent: true },
      { $set: { archived: false, archived_with_parent: false } },
    );
    await db.Memory.update(memory.id, { archived: false, restored_at: new Date().toISOString() });
    await audit(base44, access, {
      action: "memory.restored",
      resource_type: "memory",
      resource_id: memory.id,
      summary: `Memory restored: ${memory.title}`,
    });
    return { ok: true };
  });

export const restoreReminder = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ reminder_id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireOwner(base44, context.user);
    const db = base44.asServiceRole.entities;
    const reminder = await db.Reminder.get(data.reminder_id).catch(() => null);
    if (!reminder || reminder.care_space_id !== access.space.id) throw fail(404, "That reminder could not be found.");

    await db.Reminder.update(reminder.id, {
      archived: false,
      active: true,
      restored_at: new Date().toISOString(),
    });
    await audit(base44, access, {
      action: "reminder.restored",
      resource_type: "reminder",
      resource_id: reminder.id,
      summary: `Reminder restored: ${reminder.title}`,
    });
    return { ok: true };
  });