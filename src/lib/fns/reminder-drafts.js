import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { fail, requireActiveMember } from "@/lib/server/access.server";

/**
 * A reminder the spoken companion wrote down.
 *
 * It is only ever a proposal, owned by the person who spoke, in the care space
 * they were speaking in. Saving it is their own action: the screen sends the
 * fields they confirmed to the same saveReminder path a typed reminder uses.
 */

export const listReminderDrafts = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    const page = await base44.asServiceRole.entities.ReminderDraft.filter(
      { care_space_id: access.space.id, user_id: context.user.id, status: "proposed" },
      { sort: "-created_date", limit: 5 },
    );

    return {
      can_create: access.can("reminders", "create"),
      items: (page.items || []).map((draft) => ({
        id: draft.id,
        title: draft.title || "",
        note: draft.note || "",
        spoken_text: draft.spoken_text || "",
        time_of_day: draft.time_of_day || "",
        recurrence: draft.recurrence || "once",
        weekday: draft.weekday ?? 1,
        month_day: draft.month_day || 0,
        interval_unit: draft.interval_unit || "days",
        interval_count: draft.interval_count || 1,
        date: draft.date || "",
        priority: draft.priority || "normal",
        source: draft.source || "voice",
        created_date: draft.created_date || "",
      })),
    };
  });

export const resolveReminderDraft = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      draft_id: z.string().min(1).max(80),
      outcome: z.enum(["saved", "dismissed"]),
      reminder_id: z.string().max(80).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    const db = base44.asServiceRole.entities;

    const draft = await db.ReminderDraft.get(data.draft_id).catch(() => null);
    if (!draft || draft.care_space_id !== access.space.id || draft.user_id !== context.user.id) {
      throw fail(404, "That draft could not be found.");
    }

    await db.ReminderDraft.update(draft.id, {
      status: data.outcome,
      saved_reminder_id: data.reminder_id || "",
      resolved_at: new Date().toISOString(),
    });
    return { ok: true };
  });