import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { escapeRegex, requireActiveMember } from "@/lib/server/access.server";

const MAX_RESULTS = 200;

/**
 * One search box for the whole care space. Each group is returned only when the
 * caller may view that resource, and every result carries the id its screen
 * needs. A patient's search never reaches a caregiver-only memory.
 */
export const searchEverything = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ query: z.string().trim().min(1).max(120), limit: z.number().int().min(8).max(MAX_RESULTS).default(8), group: z.enum(["memories", "reminders", "routines", "people"]).optional(), cursor: z.string().max(1000).optional() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    const db = base44.asServiceRole.entities;
    const text = { $regex: escapeRegex(data.query), $options: "i" };
    const space = access.space.id;
    const groups = [];

    if ((!data.group || data.group === "memories") && (access.can("memories", "view"))) {
      const filter = {
        care_space_id: space,
        archived: { $ne: true },
        $or: [{ title: text }, { body: text }, { place: text }, { people: text }, { tags: text }],
      };
      if (access.role === "patient") filter.visibility = { $ne: "caregiver" };
      const page = await db.Memory.filter(filter, { sort: "-created_date", limit: data.limit, ...(data.cursor ? { cursor: data.cursor } : {}) });
      if (page.has_more && !page.next_cursor) throw new Error("Search pagination could not continue.");
      groups.push({
        key: "memories",
        label: "Memories",
        has_more: !!page.has_more,
        next_cursor: page.next_cursor || null,
        items: (page.items || []).map((memory) => ({
          id: memory.id,
          title: memory.title,
          detail: [memory.place, memory.memory_date].filter(Boolean).join(" · ") || "No date recorded",
        })),
      });
    }

    if ((!data.group || data.group === "reminders") && (access.can("reminders", "view"))) {
      const page = await db.Reminder.filter(
        { care_space_id: space, archived: { $ne: true }, $or: [{ title: text }, { note: text }] },
        { limit: data.limit, ...(data.cursor ? { cursor: data.cursor } : {}) },
      );
      if (page.has_more && !page.next_cursor) throw new Error("Search pagination could not continue.");
      groups.push({
        key: "reminders",
        label: "Reminders",
        has_more: !!page.has_more,
        next_cursor: page.next_cursor || null,
        items: (page.items || []).map((reminder) => ({
          id: reminder.id,
          title: reminder.title,
          detail: [reminder.time_of_day, reminder.recurrence].filter(Boolean).join(" · "),
        })),
      });
    }

    if ((!data.group || data.group === "routines") && (access.can("routines", "view"))) {
      const page = await db.Routine.filter(
        { care_space_id: space, archived: { $ne: true }, $or: [{ name: text }, { description: text }] },
        { limit: data.limit, ...(data.cursor ? { cursor: data.cursor } : {}) },
      );
      if (page.has_more && !page.next_cursor) throw new Error("Search pagination could not continue.");
      groups.push({
        key: "routines",
        label: "Routines",
        has_more: !!page.has_more,
        next_cursor: page.next_cursor || null,
        items: (page.items || []).map((routine) => ({
          id: routine.id,
          title: routine.name,
          detail: routine.time_of_day || "",
        })),
      });
    }

    if ((!data.group || data.group === "people") && (access.role !== "patient" && access.role !== "contributor")) {
      const page = await db.Member.filter(
        { care_space_id: space, status: "active", $or: [{ full_name: text }, { relation: text }] },
        { limit: data.limit, ...(data.cursor ? { cursor: data.cursor } : {}) },
      );
      if (page.has_more && !page.next_cursor) throw new Error("Search pagination could not continue.");
      groups.push({
        key: "people",
        label: "People",
        has_more: !!page.has_more,
        next_cursor: page.next_cursor || null,
        items: (page.items || []).map((member) => ({
          id: member.id,
          title: member.full_name || member.email || "A member",
          detail: member.relation || member.role || "",
        })),
      });
    }

    const total = groups.reduce((sum, group) => sum + group.items.length, 0);
    return { query: data.query, groups: groups.filter((group) => group.items.length), total };
  });