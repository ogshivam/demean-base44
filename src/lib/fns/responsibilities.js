import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { audit, fail, requireActiveMember, requireMember } from "@/lib/server/access.server";
import { notifyPerson } from "@/lib/server/notify.server";

/**
 * A responsibility is a caring task given to one named member. Assigning it is
 * a grant action (`responsibilities.create`); everything the assigned person
 * does with it afterwards - accepting, declining, completing, handing it off -
 * belongs to them by virtue of being the person it is assigned to, the same
 * way acknowledging a reminder belongs to the patient it is for, not to
 * whoever holds a grant. See `permissions.js`.
 */

const shape = (row) => ({
  id: row.id,
  title: row.title,
  detail: row.detail || "",
  due_date: row.due_date || "",
  status: row.status || "requested",
  assigned_member_id: row.assigned_member_id,
  assigned_name: row.assigned_name || "",
  requested_by_name: row.requested_by_name || "",
  responded_at: row.responded_at || "",
  response_note: row.response_note || "",
  completed_at: row.completed_at || "",
  completed_by_name: row.completed_by_name || "",
  completion_note: row.completion_note || "",
  handed_off_to_name: row.handed_off_to_name || "",
  handoff_note: row.handoff_note || "",
  handoff_at: row.handoff_at || "",
  created_by_name: row.created_by_name || "",
});

async function notifyAssignee(base44, access, member, { title, body, kind, relatedId }) {
  if (!member?.user_id) return { landed: false, reason: "Not signed in yet." };
  const delivery = await notifyPerson(base44, {
    careSpaceId: access.space.id,
    timeZone: access.space.timezone || "UTC",
    userId: member.user_id,
    kind,
    title,
    body,
    relatedId,
    url: "/caregiver/responsibilities",
  });
  const landed = (delivery.sent || 0) > 0 || (delivery.notice || 0) > 0;
  return { landed, reason: delivery.reason || "" };
}

/** Everyone sees what is assigned to them; a grant holder sees everyone's. */
export const listResponsibilities = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    const db = base44.asServiceRole.entities;

    const canViewAll = access.can("responsibilities", "view");
    const canAssign = access.can("responsibilities", "create");
    const query = canViewAll
      ? { care_space_id: access.space.id, archived: { $ne: true } }
      : { care_space_id: access.space.id, assigned_member_id: access.member.id, archived: { $ne: true } };

    const page = await db.Responsibility.filter(query, { sort: "-created_date", limit: 200 });
    const items = (page.items || []).map(shape);

    // The roster is only ever needed to assign something, or to hand off
    // something already accepted - never just to see one's own list. A
    // contributor whose only grant is `stories` never reaches this read, so
    // their own care space's other names and emails stay out of their response.
    const needsRoster = canAssign || items.some((item) => item.assigned_member_id === access.member.id && item.status === "accepted");
    const members = needsRoster
      ? (await db.Member.filter({ care_space_id: access.space.id, status: "active" }, { limit: 50 })).items || []
      : [];

    return {
      can_assign: canAssign,
      mine_only: !canViewAll,
      my_member_id: access.member.id,
      members: members
        .filter((member) => member.role !== "patient")
        .map((member) => ({ id: member.id, name: member.full_name || member.email || "A relative" })),
      items,
    };
  });

export const assignResponsibility = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      title: z.string().trim().min(1).max(140),
      detail: z.string().trim().max(600).optional(),
      due_date: z.string().max(10).optional(),
      assigned_member_id: z.string().min(1).max(80),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "responsibilities", "create");
    const db = base44.asServiceRole.entities;

    const assignee = await db.Member.get(data.assigned_member_id).catch(() => null);
    if (!assignee || assignee.care_space_id !== access.space.id || assignee.status !== "active") {
      throw fail(404, "That family member could not be found.");
    }

    const row = await db.Responsibility.create({
      care_space_id: access.space.id,
      title: data.title,
      detail: data.detail || "",
      due_date: data.due_date || "",
      assigned_member_id: assignee.id,
      assigned_name: assignee.full_name || assignee.email || "A relative",
      status: "requested",
      requested_by_member_id: access.member.id,
      requested_by_name: access.member.full_name || access.member.email || "",
      created_by_name: access.member.full_name || access.member.email || "",
    });

    await audit(base44, access, {
      action: "responsibility.assigned",
      resource_type: "responsibility",
      resource_id: row.id,
      summary: `${row.assigned_name} was asked to help with "${row.title}"`,
    });

    const delivery = await notifyAssignee(base44, access, assignee, {
      title: "A family member needs your help",
      body: `${access.member.full_name || access.member.email || "Someone"} asked you to help with "${row.title}".`,
      kind: "general",
      relatedId: row.id,
    });

    return { id: row.id, notified: delivery.landed, notify_reason: delivery.landed ? "" : delivery.reason };
  });

/** Only the person it is assigned to may accept or decline it. */
export const respondToResponsibility = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1).max(80), action: z.enum(["accept", "decline"]), note: z.string().trim().max(400).optional() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    const db = base44.asServiceRole.entities;

    const row = await db.Responsibility.get(data.id).catch(() => null);
    if (!row || row.care_space_id !== access.space.id) throw fail(404, "That responsibility could not be found.");
    if (row.assigned_member_id !== access.member.id) throw fail(403, "This was not asked of you.");
    if (row.status !== "requested") throw fail(400, "This has already been responded to.");

    const status = data.action === "accept" ? "accepted" : "declined";
    const updated = await db.Responsibility.update(row.id, {
      status,
      responded_at: new Date().toISOString(),
      response_note: data.note || "",
    });

    await audit(base44, access, {
      action: `responsibility.${status}`,
      resource_type: "responsibility",
      resource_id: row.id,
      summary: `${access.member.full_name || access.member.email || "A relative"} ${status} "${row.title}"`,
    });

    let delivery = { landed: false, reason: "" };
    const requester = row.requested_by_member_id ? await db.Member.get(row.requested_by_member_id).catch(() => null) : null;
    if (requester) {
      delivery = await notifyAssignee(base44, access, requester, {
        title: status === "accepted" ? "Your request was accepted" : "Your request was declined",
        body: `${access.member.full_name || access.member.email || "A relative"} ${status} "${row.title}".`,
        kind: "general",
        relatedId: row.id,
      });
    }

    return { ok: true, status, item: shape(updated || row), notified: delivery.landed, notify_reason: delivery.landed ? "" : delivery.reason };
  });

/** Completion is the assigned person's own statement, nothing more. */
export const completeResponsibility = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1).max(80), note: z.string().trim().max(400).optional() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    const db = base44.asServiceRole.entities;

    const row = await db.Responsibility.get(data.id).catch(() => null);
    if (!row || row.care_space_id !== access.space.id) throw fail(404, "That responsibility could not be found.");
    if (row.assigned_member_id !== access.member.id) throw fail(403, "This was not asked of you.");
    if (row.status !== "accepted") throw fail(400, "Accept this before marking it done.");

    const updated = await db.Responsibility.update(row.id, {
      status: "done",
      completed_at: new Date().toISOString(),
      completed_by_name: access.member.full_name || access.member.email || "",
      completion_note: data.note || "",
    });

    await audit(base44, access, {
      action: "responsibility.completed",
      resource_type: "responsibility",
      resource_id: row.id,
      summary: `"${row.title}" was marked done by ${access.member.full_name || access.member.email || "a relative"}`,
    });

    return { ok: true, item: shape(updated || row) };
  });

/**
 * Handing off is the assigned person's own choice to pass it to someone else.
 * The new person starts exactly where a fresh assignment does - `requested`,
 * needing their own acceptance - so a handover can never be read as the new
 * person having already agreed to it.
 */
export const handOffResponsibility = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1).max(80), to_member_id: z.string().min(1).max(80), note: z.string().trim().max(400).optional() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    const db = base44.asServiceRole.entities;

    const row = await db.Responsibility.get(data.id).catch(() => null);
    if (!row || row.care_space_id !== access.space.id) throw fail(404, "That responsibility could not be found.");
    if (row.assigned_member_id !== access.member.id) throw fail(403, "This was not asked of you.");
    if (row.status !== "accepted") throw fail(400, "Only something you have already accepted can be handed off.");

    const next = await db.Member.get(data.to_member_id).catch(() => null);
    if (!next || next.care_space_id !== access.space.id || next.status !== "active") {
      throw fail(404, "That family member could not be found.");
    }
    if (next.id === access.member.id) throw fail(400, "Choose someone else to hand this off to.");

    const updated = await db.Responsibility.update(row.id, {
      status: "requested",
      assigned_member_id: next.id,
      assigned_name: next.full_name || next.email || "A relative",
      responded_at: "",
      response_note: "",
      handed_off_to_member_id: next.id,
      handed_off_to_name: next.full_name || next.email || "",
      handoff_note: data.note || "",
      handoff_at: new Date().toISOString(),
    });

    await audit(base44, access, {
      action: "responsibility.handed_off",
      resource_type: "responsibility",
      resource_id: row.id,
      summary: `${access.member.full_name || access.member.email || "A relative"} handed "${row.title}" to ${updated?.assigned_name || next.full_name}`,
    });

    const delivery = await notifyAssignee(base44, access, next, {
      title: "A family member needs your help",
      body: `${access.member.full_name || access.member.email || "Someone"} handed you "${row.title}".`,
      kind: "general",
      relatedId: row.id,
    });

    return { ok: true, item: shape(updated || row), notified: delivery.landed, notify_reason: delivery.landed ? "" : delivery.reason };
  });
