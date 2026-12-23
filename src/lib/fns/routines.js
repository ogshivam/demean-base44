import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { audit, fail, requireMember } from "@/lib/server/access.server";
import { removeRoutineForUser, syncRoutineForUser } from "@/lib/server/calendar-sync.server";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const routineSchema = z.object({
  id: z.string().max(80).optional(),
  name: z.string().min(1).max(120),
  description: z.string().max(400).optional(),
  time_of_day: z.string().regex(TIME_RE),
  days_of_week: z.array(z.number().int().min(0).max(6)).max(7),
  steps: z.array(z.string().max(120)).max(12),
  memory_id: z.string().max(80).optional(),
  guided: z.boolean().optional(),
  active: z.boolean(),
});

const shape = (routine) => ({
  id: routine.id,
  name: routine.name,
  description: routine.description || "",
  time_of_day: routine.time_of_day,
  days_of_week: routine.days_of_week || [],
  steps: (routine.steps || []).map((step) => step.label).filter(Boolean),
  memory_id: routine.memory_id || "",
  guided: routine.guided === true,
  active: routine.active !== false,
  created_by_name: routine.created_by_name || "",
});

/**
 * Routines are the familiar shape of a day — morning, meals, evening. They are
 * shown, not enforced: nothing here ever changes medication or care on its own.
 */
export const listRoutines = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "routines", "view");
    const page = await base44.asServiceRole.entities.Routine.filter(
      { care_space_id: access.space.id, archived: { $ne: true } },
      { sort: "time_of_day", limit: 100 },
    );
    return {
      can_create: access.can("routines", "create"),
      can_edit: access.can("routines", "edit"),
      can_delete: access.can("routines", "delete"),
      items: (page.items || []).map(shape),
    };
  });

export const saveRoutine = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(routineSchema)
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const db = base44.asServiceRole.entities;

    const payload = {
      name: data.name,
      description: data.description || "",
      time_of_day: data.time_of_day,
      days_of_week: data.days_of_week,
      steps: data.steps.filter(Boolean).map((label) => ({ label })),
      memory_id: data.memory_id || "",
      guided: data.guided === true,
      active: data.active,
    };

    if (data.id) {
      const access = await requireMember(base44, context.user, "routines", "edit");
      const existing = await db.Routine.get(data.id).catch(() => null);
      if (!existing || existing.care_space_id !== access.space.id) throw fail(404, "That routine could not be found.");
      await db.Routine.update(existing.id, payload);
      await audit(base44, access, {
        action: "routine.updated",
        resource_type: "routine",
        resource_id: existing.id,
        summary: `Routine updated: ${data.name}`,
      });
      // The caregiver's own calendar follows the change. A calendar failure
      // never stops the routine itself from being saved.
      const saved = { ...payload, id: existing.id, care_space_id: access.space.id };
      await (payload.active
        ? syncRoutineForUser(base44, { space: access.space, user: context.user, routine: saved })
        : removeRoutineForUser(base44, { space: access.space, user: context.user, routineId: existing.id })
      ).catch(() => {});
      return { id: existing.id };
    }

    const access = await requireMember(base44, context.user, "routines", "create");
    const routine = await db.Routine.create({
      ...payload,
      care_space_id: access.space.id,
      created_by_name: access.member.full_name || access.member.email || "",
    });
    await audit(base44, access, {
      action: "routine.created",
      resource_type: "routine",
      resource_id: routine.id,
      summary: `Routine added: ${data.name}`,
    });
    if (payload.active) {
      await syncRoutineForUser(base44, {
        space: access.space,
        user: context.user,
        routine: { ...payload, id: routine.id, care_space_id: access.space.id },
      }).catch(() => {});
    }
    return { id: routine.id };
  });

export const archiveRoutine = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1).max(80), reason: z.string().max(200).optional() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "routines", "delete");
    const db = base44.asServiceRole.entities;
    const routine = await db.Routine.get(data.id).catch(() => null);
    if (!routine || routine.care_space_id !== access.space.id) throw fail(404, "That routine could not be found.");

    await db.Routine.update(routine.id, {
      active: false,
      archived: true,
      archived_at: new Date().toISOString(),
      archived_by_name: access.member.full_name || access.member.email || "",
      archive_reason: data.reason || "",
    });
    await audit(base44, access, {
      action: "routine.archived",
      resource_type: "routine",
      resource_id: routine.id,
      summary: `Routine archived: ${routine.name}`,
    });
    // Its event comes off this caregiver's calendar with it.
    await removeRoutineForUser(base44, {
      space: access.space,
      user: context.user,
      routineId: routine.id,
    }).catch(() => {});
    return { ok: true };
  });