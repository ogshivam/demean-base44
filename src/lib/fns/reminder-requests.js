import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { fail, requireActiveMember, notifyMembers } from "@/lib/server/access.server";

export async function createPatientReminderRequest(base44, user, access, wording) {
  if (access.role !== "patient") throw fail(403, "Only the patient can send this request.");
  const text = typeof wording === "string" ? wording.trim().slice(0, 300) : "";
  if (text.length < 3) throw fail(400, "Please say what you would like to remember.");
  const db = base44.asServiceRole.entities;
  const page = await db.ReminderRequest.filter({ care_space_id: access.space.id, patient_user_id: user.id, status: "pending" }, { limit: 20 });
  const existing = (page.items || []).find((item) => item.wording === text);
  if (existing) return { id: existing.id, duplicate: true };
  if ((page.items || []).length >= 20) throw fail(429, "You have several requests waiting already.");
  const item = await db.ReminderRequest.create({ care_space_id: access.space.id, patient_user_id: user.id, wording: text, status: "pending" });
  let notified = false;
  try {
    const members = await db.Member.filter({ care_space_id: access.space.id, status: "active" });
    const grants = await db.PermissionGrant.filter({ care_space_id: access.space.id, archived: { $ne: true } });
    const recipients = members.filter((member) => member.user_id && (member.role === "owner" || (member.role !== "patient" && grants.some((grant) => grant.member_id === member.id && grant.resource_type === "reminders" && (grant.allowed_actions || []).includes("create")))));
    await notifyMembers(base44, access, { resource: "reminders", action: "create", title: "Reminder request", body: "A reminder request is waiting for review in Demean.", kind: "reminder_request", related_id: item.id });
    notified = recipients.length > 0;
  } catch { notified = false; }
  return { id: item.id, notified };
}

export const sendReminderRequest = createServerFn({ method: "POST" }).middleware([requireUser])
  .validator(z.object({ wording: z.string().trim().min(3).max(300) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    return createPatientReminderRequest(base44, context.user, await requireActiveMember(base44, context.user), data.wording);
  });

export const listReminderRequests = createServerFn({ method: "POST" }).middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    const patient = access.role === "patient";
    if (!patient && !access.can("reminders", "create")) throw fail(403, "You cannot review reminder requests.");
    const filter = { care_space_id: access.space.id, ...(patient ? { patient_user_id: context.user.id } : {}) };
    const page = await base44.asServiceRole.entities.ReminderRequest.filter(filter, { sort: "-created_date", limit: 30 });
    return { patient, items: (page.items || []).map((row) => ({ id: row.id, wording: row.wording, status: row.status, can_resume: !patient && row.status === "reviewing" && row.reviewer_user_id === context.user.id, review_request_id: !patient && row.reviewer_user_id === context.user.id ? row.review_request_id || "" : "" })) };
  });

export const resolveReminderRequest = createServerFn({ method: "POST" }).middleware([requireUser])
  .validator(z.object({ id: z.string().min(1).max(80), outcome: z.enum(["declined", "cancelled"]), reminder_id: z.string().max(80).optional() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    const db = base44.asServiceRole.entities;
    const row = await db.ReminderRequest.get(data.id).catch(() => null);
    if (!row || row.care_space_id !== access.space.id) throw fail(404, "Request not found.");
    if (data.outcome === "cancelled") {
      if (access.role !== "patient" || row.patient_user_id !== context.user.id) throw fail(403, "You cannot cancel this request.");
    } else if (!access.can("reminders", "create") || access.role === "patient") throw fail(403, "You cannot review this request.");
    const result = await db.ReminderRequest.updateMany({ id: row.id, status: "pending" }, { $set: { status: data.outcome, reminder_id: data.reminder_id || "", resolved_at: new Date().toISOString() } });
    if (!result?.updated) throw fail(409, "This request has already been resolved.");
    return { ok: true };
  });
