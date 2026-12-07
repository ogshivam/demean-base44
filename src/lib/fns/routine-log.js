import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { pickRoutineLog } from "@/lib/routine-log-pick";
import {
  audit,
  fail,
  notifyMembers,
  requireActiveMember,
  requireMember,
  zonedNow,
} from "@/lib/server/access.server";

const logFor = async (db, access, routineId, date) => {
  const rows = await db.RoutineLog.filter({ care_space_id: access.space.id, routine_id: routineId, on_date: date });
  const winner = pickRoutineLog(rows);
  // Self-heal a race that already happened, so "done" stops flipping between
  // reloads. Best effort: losing the cleanup must not fail the user's tap.
  if (rows && rows.length > 1) {
    await Promise.all(
      rows.filter((row) => row.id !== winner.id).map((row) => db.RoutineLog.delete(row.id).catch(() => {})),
    );
  }
  return winner;
};

/** "I've done this" — recorded for today only; tomorrow starts fresh. */
export const completeRoutine = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ routine_id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "routines", "acknowledge");
    const db = base44.asServiceRole.entities;
    const routine = await db.Routine.get(data.routine_id).catch(() => null);
    if (!routine || routine.care_space_id !== access.space.id) throw fail(404, "That routine could not be found.");

    const date = zonedNow(access.space.timezone || "UTC").date;
    const payload = {
      status: "done",
      done_at: new Date().toISOString(),
      snoozed_until: "",
      member_id: access.member.id,
      created_by_name: access.member.full_name || access.member.email || "",
    };

    const existing = await logFor(db, access, routine.id, date);
    if (existing) await db.RoutineLog.update(existing.id, payload);
    else await db.RoutineLog.create({ care_space_id: access.space.id, routine_id: routine.id, on_date: date, ...payload });

    await audit(base44, access, {
      action: "routine.completed",
      resource_type: "routine",
      resource_id: routine.id,
      summary: `${routine.name} marked as done`,
    });
    return { ok: true };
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

    const existing = await logFor(db, access, routine.id, date);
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
    const db = base44.asServiceRole.entities;
    const who = access.member.full_name || "Someone";

    await notifyMembers(base44, access, {
      resource: "reminders",
      action: "view",
      title: "Help asked for",
      body: `${who} asked for help with “${data.label}”.`,
      kind: "general",
      related_id: "",
    });

    await audit(base44, access, {
      action: "help.requested",
      resource_type: data.kind || "routine",
      resource_id: "",
      summary: `${who} asked for help with “${data.label}”`,
    });

    return { ok: true };
  });