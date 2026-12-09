import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { QUADRANTS } from "@/lib/priority-quadrants";
import { audit, fail, requireMember } from "@/lib/server/access.server";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Priority records pre-date the two-axis board. A level cannot perfectly express
// urgency and importance, so legacy values retain their least surprising meaning
// until a caregiver explicitly classifies the item.
function quadrantFor(row) {
  if (typeof row.is_urgent === "boolean" || typeof row.is_important === "boolean") {
    return { urgent: row.is_urgent === true, important: row.is_important === true };
  }
  return {
    urgent: row.level === "urgent",
    important: row.level === "urgent" || row.level === "high" || row.level === "normal",
  };
}

const prioritySchema = z.object({
  id: z.string().max(80).optional(),
  title: z.string().min(1).max(140),
  detail: z.string().max(600).optional(),
  level: z.enum(["low", "normal", "high", "urgent"]),
  is_urgent: z.boolean().optional(),
  is_important: z.boolean().optional(),
  status: z.enum(["open", "in_progress", "done"]),
  due_date: z.string().max(10).optional(),
  owner_member_id: z.string().max(80).optional(),
  related_reminder_id: z.string().max(80).optional(),
  related_memory_id: z.string().max(80).optional(),
});

const shape = (row) => ({
  id: row.id,
  title: row.title,
  detail: row.detail || "",
  level: row.level || "normal",
  is_urgent: quadrantFor(row).urgent,
  is_important: quadrantFor(row).important,
  position: typeof row.position === "number" ? row.position : null,
  status: row.status || "open",
  due_date: row.due_date || "",
  owner_member_id: row.owner_member_id || "",
  owner_name: row.owner_name || "",
  related_reminder_id: row.related_reminder_id || "",
  related_memory_id: row.related_memory_id || "",
  created_by_name: row.created_by_name || "",
  completed_at: row.completed_at || "",
  completed_by_name: row.completed_by_name || "",
});

/**
 * The priority board is a caregiver's own working list. It is never a clinical
 * assessment: nothing here is scored, predicted or interpreted.
 */
export const listPriority = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "priority", "view");
    const db = base44.asServiceRole.entities;

    const [page, members] = await Promise.all([
      db.PriorityItem.filter(
        { care_space_id: access.space.id, archived: { $ne: true } },
        { sort: "-created_date", limit: 200 },
      ),
      db.Member.filter({ care_space_id: access.space.id, status: "active" }, { limit: 50 }),
    ]);

    return {
      can_create: access.can("priority", "create"),
      can_edit: access.can("priority", "edit"),
      can_delete: access.can("priority", "delete"),
      can_create_reminder: access.can("reminders", "create"),
      owners: (members.items || [])
        .filter((member) => member.role !== "patient")
        .map((member) => ({ id: member.id, name: member.full_name || member.email || "Caregiver" })),
      items: (page.items || []).map(shape),
    };
  });

export const savePriority = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(prioritySchema)
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const db = base44.asServiceRole.entities;

    if (data.due_date && !DATE_RE.test(data.due_date)) throw fail(400, "Please use a valid date.");

    let ownerName = "";
    if (data.owner_member_id) {
      // Membership first, then the read. Nothing leaked either way, because
      // the check below gates the result - but reading a record before
      // establishing who is asking is how a leak gets added later by someone
      // who trusts the line above it.
      const access = await requireMember(base44, context.user, "priority", "view");
      const owner = await db.Member.get(data.owner_member_id).catch(() => null);
      if (!owner || owner.care_space_id !== access.space.id) throw fail(404, "That caregiver could not be found.");
      ownerName = owner.full_name || owner.email || "";
    }

    const payloadFor = (existing = null) => {
      const current = existing ? quadrantFor(existing) : { urgent: false, important: false };
      return {
      title: data.title,
      detail: data.detail || "",
      level: data.level,
      is_urgent: typeof data.is_urgent === "boolean" ? data.is_urgent : current.urgent,
      is_important: typeof data.is_important === "boolean" ? data.is_important : current.important,
      status: data.status,
      due_date: data.due_date || "",
      owner_member_id: data.owner_member_id || "",
      owner_name: ownerName,
      related_reminder_id: data.related_reminder_id || "",
      related_memory_id: data.related_memory_id || "",
      };
    };

    if (data.id) {
      const access = await requireMember(base44, context.user, "priority", "edit");
      const existing = await db.PriorityItem.get(data.id).catch(() => null);
      if (!existing || existing.care_space_id !== access.space.id) throw fail(404, "That item could not be found.");
      await db.PriorityItem.update(existing.id, payloadFor(existing));
      await audit(base44, access, {
        action: "priority.updated",
        resource_type: "priority",
        resource_id: existing.id,
        summary: `Priority item updated: ${data.title}`,
      });
      return { id: existing.id };
    }

    const access = await requireMember(base44, context.user, "priority", "create");
    const item = await db.PriorityItem.create({
      ...payloadFor(),
      care_space_id: access.space.id,
      position: Date.now(),
      created_by_name: access.member.full_name || access.member.email || "",
    });
    await audit(base44, access, {
      action: "priority.created",
      resource_type: "priority",
      resource_id: item.id,
      summary: `Priority item added: ${data.title}`,
    });
    return { id: item.id };
  });

/** Completing is recorded as the caregiver's own statement, nothing more. */
export const setPriorityStatus = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1).max(80), status: z.enum(["open", "in_progress", "done"]) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "priority", "edit");
    const db = base44.asServiceRole.entities;
    const item = await db.PriorityItem.get(data.id).catch(() => null);
    if (!item || item.care_space_id !== access.space.id) throw fail(404, "That item could not be found.");

    const done = data.status === "done";
    await db.PriorityItem.update(item.id, {
      status: data.status,
      completed_at: done ? new Date().toISOString() : "",
      completed_by_name: done ? access.member.full_name || access.member.email || "" : "",
    });
    await audit(base44, access, {
      action: done ? "priority.completed" : "priority.reopened",
      resource_type: "priority",
      resource_id: item.id,
      summary: `${item.title} marked ${done ? "done" : "open again"}`,
    });
    return { ok: true };
  });

export const archivePriority = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1).max(80), reason: z.string().max(200).optional() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "priority", "delete");
    const db = base44.asServiceRole.entities;
    const item = await db.PriorityItem.get(data.id).catch(() => null);
    if (!item || item.care_space_id !== access.space.id) throw fail(404, "That item could not be found.");

    await db.PriorityItem.update(item.id, {
      archived: true,
      archived_at: new Date().toISOString(),
      archived_by_name: access.member.full_name || access.member.email || "",
      archive_reason: data.reason || "",
    });
    await audit(base44, access, {
      action: "priority.archived",
      resource_type: "priority",
      resource_id: item.id,
      summary: `Priority item archived: ${item.title}`,
    });
    return { ok: true };
  });

/**
 * Moving a card between columns changes its place on the board and nothing else:
 * never its date, owner, note, reminder or completion state.
 */
export const movePriority = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().min(1).max(80),
      is_urgent: z.boolean(),
      is_important: z.boolean(),
      position: z.number().optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "priority", "edit");
    const db = base44.asServiceRole.entities;
    const item = await db.PriorityItem.get(data.id).catch(() => null);
    if (!item || item.care_space_id !== access.space.id) throw fail(404, "That item could not be found.");

    const patch = {
      is_urgent: data.is_urgent,
      is_important: data.is_important,
      position: typeof data.position === "number" ? data.position : Date.now(),
      updated_by_member_id: access.member.id,
      updated_at: new Date().toISOString(),
    };
    const updated = await db.PriorityItem.update(item.id, patch);

    const target =
      QUADRANTS.find(
        (quadrant) => quadrant.urgent === data.is_urgent && quadrant.important === data.is_important,
      )?.title || "another part of the board";

    await audit(base44, access, {
      action: "priority.moved",
      resource_type: "priority",
      resource_id: item.id,
      summary: `Moved “${item.title}” to ${target}`,
    });

    return { item: shape(updated || item) };
  });
