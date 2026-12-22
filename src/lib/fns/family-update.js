import { createServerFn } from "@tanstack/react-start";
import { requireUser } from "@/lib/auth-middleware";
import { audit, requireActiveMember, requireOwner } from "@/lib/server/access.server";
import { notifyPerson } from "@/lib/server/notify.server";
import { canDo } from "@/lib/permissions";

/**
 * One relative's own slice of the week, built only from what their own grants
 * let them see. A contributor who can only view stories gets the stories
 * section and nothing else; a caregiver with reminders and priority grants
 * gets those sections too. The owner always gets everything. See
 * `permissions.js` for the grant vocabulary this reuses unchanged.
 */
async function buildSections(db, access, member, since) {
  const membership = { role: member.role, grants: member.grants || [] };
  const sections = [];

  if (canDo(membership, "memories", "view")) {
    // "Approved care summaries": memories that reached the library this week.
    // A relative's own story only becomes one once a caregiver holding
    // `stories.review` has read and published it - a returned or rejected
    // story never appears here, so nothing unreviewed is ever summarised.
    const memories = (await db.Memory.filter({ care_space_id: access.space.id, created_date: { $gte: since } }, { sort: "-created_date", limit: 50 })).items || [];
    if (memories.length) {
      sections.push({ key: "memories", label: "Shared this week", lines: memories.map((memory) => memory.title) });
    }
  }

  if (canDo(membership, "checkins", "view")) {
    const checkins = (await db.CheckIn.filter({ care_space_id: access.space.id, created_date: { $gte: since } }, { limit: 200 })).items || [];
    if (checkins.length) {
      sections.push({ key: "checkins", label: "Check-ins this week", lines: [`${checkins.length} check-in${checkins.length === 1 ? "" : "s"}`] });
    }
  }

  if (canDo(membership, "priority", "view")) {
    const done = (await db.PriorityItem.filter({ care_space_id: access.space.id, status: "done", completed_at: { $gte: since } }, { limit: 100 })).items || [];
    if (done.length) {
      sections.push({ key: "priority", label: "Taken care of this week", lines: done.map((item) => item.title) });
    }
  }

  return sections;
}

async function loadGrants(db, member) {
  if (member.role === "owner") return [];
  return (await db.PermissionGrant.filter({ member_id: member.id, archived: { $ne: true } }, { limit: 50 })).items || [];
}

function summarize(sections) {
  if (!sections.length) return "Nothing new that your permissions cover this week.";
  return sections.map((section) => `${section.label}: ${section.lines.slice(0, 3).join(", ")}`).join(". ");
}

/** The caller's own preview of what this week's update would say for them. Nothing is sent. */
export const previewWeeklyFamilyUpdate = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    const db = base44.asServiceRole.entities;
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const member = { ...access.member, grants: access.grants };
    const sections = await buildSections(db, access, member, since);
    return { sections, summary: summarize(sections) };
  });

/**
 * Sent once, on demand, by the owner. Each active member is built their own
 * section list from their own grants, and each is told the true result of
 * their own notification - never a blanket "sent to the family". A member
 * whose personalised update has nothing in it is skipped rather than told
 * "nothing happened this week", which is itself information their grants may
 * not cover sharing.
 */
export const sendWeeklyFamilyUpdate = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireOwner(base44, context.user);
    const db = base44.asServiceRole.entities;
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

    const members = (await db.Member.filter({ care_space_id: access.space.id, status: "active" }, { limit: 50 })).items || [];
    const recipients = members.filter((member) => member.role !== "patient" && member.user_id);

    const results = [];
    for (const member of recipients) {
      const grants = await loadGrants(db, member);
      const sections = await buildSections(db, access, { ...member, grants }, since);
      if (!sections.length) {
        results.push({ member_id: member.id, name: member.full_name || member.email || "A relative", sent: false, reason: "Nothing their permissions cover this week." });
        continue;
      }

      const delivery = await notifyPerson(base44, {
        careSpaceId: access.space.id,
        timeZone: access.space.timezone || "UTC",
        userId: member.user_id,
        kind: "general",
        title: "Your week with Demean",
        body: summarize(sections),
        deduplicate: false,
      });
      const landed = (delivery.sent || 0) > 0 || (delivery.notice || 0) > 0;
      results.push({
        member_id: member.id,
        name: member.full_name || member.email || "A relative",
        sent: landed,
        reason: landed ? "" : delivery.reason || "Delivery did not land.",
      });
    }

    await audit(base44, access, {
      action: "family_update.sent",
      resource_type: "family_update",
      resource_id: "",
      summary: `Weekly family update attempted for ${results.length} member${results.length === 1 ? "" : "s"}, delivered to ${results.filter((row) => row.sent).length}`,
    });

    return { results };
  });
