import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { markRoutineDone, routineLogFor, saveRoutineProgress } from "@/lib/server/acknowledge.server";
import { isAssistanceLevel } from "@/lib/guided-steps";
import { tellFamily } from "@/lib/server/tell-family.server";
import {
  audit,
  fail,
  requireActiveMember,
  requireMember,
  zonedNow,
} from "@/lib/server/access.server";

/** "I've done this" — recorded for today only; tomorrow starts fresh. */
export const completeRoutine = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      routine_id: z.string().min(1).max(80),
      // Only guided mode's explicit completion screen sends these; every
      // existing caller (Today's plain "Done" button, the companion) sends
      // neither and behaves exactly as before.
      assistance_level: z.enum(["alone", "prompted", "helped"]).optional(),
      completion_source: z.enum(["self", "guided", "caregiver", "companion"]).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "routines", "acknowledge");
    const db = base44.asServiceRole.entities;
    const routine = await db.Routine.get(data.routine_id).catch(() => null);
    if (!routine || routine.care_space_id !== access.space.id) throw fail(404, "That routine could not be found.");

    // Shared with the spoken companion, so both agree on what "done" means.
    await markRoutineDone(base44, access, db, routine, {
      assistance_level: isAssistanceLevel(data.assistance_level) ? data.assistance_level : undefined,
      completion_source: data.completion_source || "self",
    });
    return { ok: true };
  });

/** Guided mode's "I'm on step N" — written as a person moves through a
 * routine, never marking it done on its own. */
export const saveGuidedStep = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ routine_id: z.string().min(1).max(80), step: z.number().int().min(0).max(11) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "routines", "acknowledge");
    const db = base44.asServiceRole.entities;
    const routine = await db.Routine.get(data.routine_id).catch(() => null);
    if (!routine || routine.care_space_id !== access.space.id) throw fail(404, "That routine could not be found.");

    return saveRoutineProgress(access, db, routine, data.step);
  });

/** "Remind me later" — the routine steps back for a while, it is not skipped. */
export const snoozeRoutine = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ routine_id: z.string().min(1).max(80), minutes: z.number().int().min(5).max(720) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "routines", "acknowledge");
    const db = base44.asServiceRole.entities;
    const routine = await db.Routine.get(data.routine_id).catch(() => null);
    if (!routine || routine.care_space_id !== access.space.id) throw fail(404, "That routine could not be found.");

    const date = zonedNow(access.space.timezone || "UTC").date;
    const until = new Date(Date.now() + data.minutes * 60000).toISOString();
    const payload = {
      status: "snoozed",
      snoozed_until: until,
      done_at: "",
      member_id: access.member.id,
      created_by_name: access.member.full_name || access.member.email || "",
    };

    const existing = await routineLogFor(db, access, routine.id, date);
    if (existing) await db.RoutineLog.update(existing.id, payload);
    else await db.RoutineLog.create({ care_space_id: access.space.id, routine_id: routine.id, on_date: date, ...payload });

    await audit(base44, access, {
      action: "routine.snoozed",
      resource_type: "routine",
      resource_id: routine.id,
      summary: `${routine.name} put off for ${data.minutes} minutes`,
    });
    return { ok: true, snoozed_until: until };
  });

/** "Ask for help" reaches the people already trusted with this care space. */
export const askForHelp = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      label: z.string().min(1).max(160),
      kind: z.enum(["routine", "reminder"]).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);

    // Shared with the spoken companion, so both reach the same people the same
    // way and leave the same audit trail.
    //
    // The count is passed back, not thrown away. tellFamily returns
    // { ok: told > 0, told } precisely because a care space whose only other
    // member was invited and never signed in has nobody to tell. This handler
    // used to return { ok: true } regardless, so the patient pressing "ask for
    // help" was told their family had been asked when nobody had been
    // notified. On the screen a person reaches when they are stuck, that is
    // the worst lie this app can tell.
    const result = await tellFamily(base44, access, { label: data.label, kind: data.kind || "routine" });

    return { ok: result.ok === true, told: result.told || 0 };
  });
