import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { fail, requireActiveMember } from "@/lib/server/access.server";
import { readReminderDrafts } from "@/lib/server/today-payload.server";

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
    return readReminderDrafts(base44, access, context.user);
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