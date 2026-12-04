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

    const [memories, reminders, routines, priorities] = await Promise.all([
      db.Memory.filter({ care_space_id: access.space.id, archived: true }, { sort: "-archived_at", limit: 100 }),
      db.Reminder.filter({ care_space_id: access.space.id, archived: true }, { sort: "-archived_at", limit: 100 }),
      db.Routine.filter({ care_space_id: access.space.id, archived: true }, { sort: "-archived_at", limit: 100 }),
      db.PriorityItem.filter({ care_space_id: access.space.id, archived: true }, { sort: "-archived_at", limit: 100 }),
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
      routines: (routines.items || []).map((routine) => ({
        id: routine.id,
        title: routine.name,
        time_of_day: routine.time_of_day || "",
        archived_at: routine.archived_at || "",
        archived_by_name: routine.archived_by_name || "",
        archive_reason: routine.archive_reason || "",
        created_by_name: routine.created_by_name || "",
        created_date: routine.created_date || "",
      })),
      priorities: (priorities.items || []).map((item) => ({
        id: item.id,
        title: item.title,
        time_of_day: "",
        archived_at: item.archived_at || "",
        archived_by_name: item.archived_by_name || "",
        archive_reason: item.archive_reason || "",
        created_by_name: item.created_by_name || "",
        created_date: item.created_date || "",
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

export const restoreRoutine = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ routine_id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireOwner(base44, context.user);
    const db = base44.asServiceRole.entities;
    const routine = await db.Routine.get(data.routine_id).catch(() => null);
    if (!routine || routine.care_space_id !== access.space.id) throw fail(404, "That routine could not be found.");

    await db.Routine.update(routine.id, { archived: false, active: true });
    await audit(base44, access, {
      action: "routine.restored",
      resource_type: "routine",
      resource_id: routine.id,
      summary: `Routine restored: ${routine.name}`,
    });
    return { ok: true };
  });

export const restorePriority = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ item_id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireOwner(base44, context.user);
    const db = base44.asServiceRole.entities;
    const item = await db.PriorityItem.get(data.item_id).catch(() => null);
    if (!item || item.care_space_id !== access.space.id) throw fail(404, "That item could not be found.");

    await db.PriorityItem.update(item.id, { archived: false });
    await audit(base44, access, {
      action: "priority.restored",
      resource_type: "priority",
      resource_id: item.id,
      summary: `Priority item restored: ${item.title}`,
    });
    return { ok: true };
  });