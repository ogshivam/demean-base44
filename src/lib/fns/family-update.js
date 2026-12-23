import { createServerFn } from "@tanstack/react-start";
import { requireUser } from "@/lib/auth-middleware";
import { audit, requireOwner } from "@/lib/server/access.server";
import { notifyPerson } from "@/lib/server/notify.server";
import { canDo } from "@/lib/permissions";
import { entityPages } from "@/lib/entity-pages";

// How many titles one section will actually list. Reaching it is disclosed in
// the section itself rather than silently cutting the list short - the point
// of this digest is that a relative can trust what it says.
const LISTED = 25;

/** Every row matching the query, paged, never a first page passed off as the whole. */
async function collect(entity, query, options) {
  const rows = [];
  for await (const row of entityPages(entity, query, 200, options)) rows.push(row);
  return rows;
}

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
    const memories = await collect(db.Memory, { care_space_id: access.space.id, created_date: { $gte: since } }, { sort: "-created_date" });
    if (memories.length) {
      const lines = memories.slice(0, LISTED).map((memory) => memory.title);
      if (memories.length > LISTED) lines.push(`and ${memories.length - LISTED} more`);
      sections.push({ key: "memories", label: "Shared this week", lines });
    }
  }

  if (canDo(membership, "checkins", "view")) {
    // Counted, not measured by the length of one page: this number is stated
    // as fact in the digest, and a page limit would have made it quietly wrong
    // in exactly the busy week a family most wants an accurate figure.
    const checkins = await db.CheckIn.count({ care_space_id: access.space.id, created_date: { $gte: since } });
    if (checkins) {
      sections.push({ key: "checkins", label: "Check-ins this week", lines: [`${checkins} check-in${checkins === 1 ? "" : "s"}`] });
    }
  }

  if (canDo(membership, "priority", "view")) {
    const done = await collect(db.PriorityItem, { care_space_id: access.space.id, status: "done", completed_at: { $gte: since } });
    if (done.length) {
      const lines = done.slice(0, LISTED).map((item) => item.title);
      if (done.length > LISTED) lines.push(`and ${done.length - LISTED} more`);
      sections.push({ key: "priority", label: "Taken care of this week", lines });
    }
  }

  return sections;
}

async function loadGrants(db, member) {
  if (member.role === "owner") return [];
  // Paged: a member whose grants ran past one page would have lost the rest,
  // and the digest would have quietly left out sections they may read.
  return collect(db.PermissionGrant, { member_id: member.id, archived: { $ne: true } });
}

/**
 * Counts only, never titles - a push notification lands on a lock screen,
 * and this app's convention (see notify.server.js, reminders.js, stories.js)
 * is that nothing sensitive goes in a title or body. The permission
 * filtering already did the real work of deciding which sections exist and
 * who is skipped; the counts are what tells someone there is something to
 * open Demean for.
 */
function summarize(sections) {
  if (!sections.length) return "Nothing new that your permissions cover this week.";
  return `${sections.map((section) => `${section.label} (${section.lines.length})`).join(" · ")}. Open Demean to read it.`;
}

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

    // Every active member, not the first fifty: a relative past the limit
    // simply never received the update, with nothing to say so.
    const members = await collect(db.Member, { care_space_id: access.space.id, status: "active" });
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
