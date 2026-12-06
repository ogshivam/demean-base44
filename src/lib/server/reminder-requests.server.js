import { fail, notifyMembers } from "@/lib/server/access.server";

/**
 * Server-only: the patient's spoken or typed reminder request. It lives here, not
 * beside the server functions, because it touches server-only code and the module
 * next door is imported by the patient's screens.
 */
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