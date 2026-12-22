import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { entityPages } from "@/lib/entity-pages";
import { audit, requireActiveMember, requireMember, zonedNow } from "@/lib/server/access.server";

const shape = (row) =>
  row
    ? {
        id: row.id,
        on_date: row.on_date || "",
        mood: row.mood || "okay",
        note: row.note || "",
        shared: row.shared !== false,
        created_by_name: row.created_by_name || "",
        created_date: row.created_date,
      }
    : null;

/** Today's check-in for the person signed in, in the care space's own day. */
export const getCheckIn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    const db = base44.asServiceRole.entities;
    const today = zonedNow(access.space.timezone || "UTC").date;

    const rows = await db.CheckIn.filter({
      care_space_id: access.space.id,
      member_id: access.member.id,
      on_date: today,
    });

    return {
      date: today,
      can_check_in: access.can("checkins", "create"),
      entry: shape(rows[0]),
    };
  });

/** One check-in per person per day; saving again simply updates today's. */
export const saveCheckIn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      mood: z.enum(["good", "okay", "hard"]),
      note: z.string().max(600).optional(),
      shared: z.boolean(),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "checkins", "create");
    const db = base44.asServiceRole.entities;
    const today = zonedNow(access.space.timezone || "UTC").date;

    const payload = {
      mood: data.mood,
      note: (data.note || "").trim(),
      shared: data.shared !== false,
      created_by_name: access.member.full_name || access.member.email || "",
    };

    const existing = (
      await db.CheckIn.filter({ care_space_id: access.space.id, member_id: access.member.id, on_date: today })
    )[0];

    let entry;
    if (existing) {
      entry = await db.CheckIn.update(existing.id, payload);
    } else {
      entry = await db.CheckIn.create({
        care_space_id: access.space.id,
        member_id: access.member.id,
        user_id: context.user.id,
        on_date: today,
        ...payload,
      });
    }

    // The words themselves stay out of the audit summary.
    await audit(base44, access, {
      action: "checkin.saved",
      resource_type: "checkin",
      resource_id: entry.id,
      summary: data.shared ? "Daily check-in shared with the family" : "Daily check-in kept private",
    });

    return { entry: shape(entry) };
  });

/** Only what the patient chose to share, newest first. */
export const listCheckIns = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "checkins", "view");
    // Fourteen rows was a silent truncation, not a window: a care space with a
    // daily check-in lost everything older than a fortnight with nothing on
    // screen to say so. The history is paged in full and the screen decides how
    // much of it to show.
    const items = [];
    for await (const row of entityPages(
      base44.asServiceRole.entities.CheckIn,
      { care_space_id: access.space.id, shared: true },
      200,
      { sort: "-on_date" },
    )) {
      items.push(shape(row));
    }
    return { items };
  });