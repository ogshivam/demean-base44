import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { entityPages } from "@/lib/entity-pages";
import { audit, fail, requireMember } from "@/lib/server/access.server";
import { describeFunctioning } from "@/lib/functioning-summary";

/**
 * Caregiver-reported observations about the person's day — never the
 * patient's own words, and never merged with them. `CheckIn` and
 * `VoiceCheckIn` are what the patient chose to say about their own day;
 * `CareObservation` and `FunctioningLog` are what a caregiver noticed. A
 * screen or a sentence that counts both together erases that line, so no
 * function in this file ever reads `CheckIn` or `VoiceCheckIn`.
 *
 * Gated on the `observations` resource, which is granted on its own and never
 * by default. Riding on the `checkins` grant would have handed every newly
 * invited caregiver a relative's private notes about someone's decline,
 * because `checkins` is in DEFAULT_CAREGIVER_GRANTS. The patient role is
 * excluded on top of the grant: these notes are about them, not theirs.
 */
function requireCaregiverAccess(access) {
  if (access.role === "patient") {
    throw fail(403, "This is recorded by caregivers, not by the person being cared for.");
  }
  return access;
}

const dateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const rangeValidator = z.object({ from: dateField, to: dateField });

/** Caregiver-reported observations, one per care space per day. */
const shapeObservation = (row) => ({
  id: row.id,
  on_date: row.on_date || "",
  memory_concern: row.memory_concern || "",
  communication: row.communication || "",
  mood: row.mood || "",
  sleep: row.sleep || "",
  appetite: row.appetite || "",
  mobility: row.mobility || "",
  functioning: row.functioning || "",
  assistance_needed: row.assistance_needed || "",
  context: row.context || "",
  created_by_name: row.created_by_name || "",
  created_date: row.created_date || "",
});

export const listCareObservations = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(rangeValidator)
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = requireCaregiverAccess(await requireMember(base44, context.user, "observations", "view"));
    const db = base44.asServiceRole.entities;

    const items = [];
    for await (const row of entityPages(
      db.CareObservation,
      { care_space_id: access.space.id, on_date: { $gte: data.from, $lte: data.to } },
      200,
      { sort: "-on_date" },
    )) {
      items.push(shapeObservation(row));
    }
    return { items };
  });

/** One observation entry per care space per day; saving again updates it. */
export const saveCareObservation = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      on_date: dateField,
      memory_concern: z.string().max(300).optional(),
      communication: z.string().max(300).optional(),
      mood: z.string().max(300).optional(),
      sleep: z.string().max(300).optional(),
      appetite: z.string().max(300).optional(),
      mobility: z.string().max(300).optional(),
      functioning: z.string().max(300).optional(),
      assistance_needed: z.string().max(300).optional(),
      context: z.string().max(1000).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = requireCaregiverAccess(await requireMember(base44, context.user, "observations", "create"));
    const db = base44.asServiceRole.entities;

    const payload = {
      memory_concern: (data.memory_concern || "").trim(),
      communication: (data.communication || "").trim(),
      mood: (data.mood || "").trim(),
      sleep: (data.sleep || "").trim(),
      appetite: (data.appetite || "").trim(),
      mobility: (data.mobility || "").trim(),
      functioning: (data.functioning || "").trim(),
      assistance_needed: (data.assistance_needed || "").trim(),
      context: (data.context || "").trim(),
      created_by_name: access.member.full_name || access.member.email || "",
    };

    const existing = (
      await db.CareObservation.filter({ care_space_id: access.space.id, on_date: data.on_date }, { limit: 1 })
    )[0];

    const saved = existing
      ? await db.CareObservation.update(existing.id, payload)
      : await db.CareObservation.create({ care_space_id: access.space.id, on_date: data.on_date, ...payload });

    await audit(base44, access, {
      action: "care_observation.saved",
      resource_type: "care_observation",
      resource_id: saved.id,
      summary: "A caregiver observation was recorded",
    });

    return { entry: shapeObservation(saved) };
  });

/** The small set of activities a caregiver has chosen to track, in order. */
export const getFunctioningActivities = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = requireCaregiverAccess(await requireMember(base44, context.user, "observations", "view"));
    const db = base44.asServiceRole.entities;

    const page = await db.FunctioningActivity.filter(
      { care_space_id: access.space.id, active: true },
      { sort: "position", limit: 50 },
    );
    return { items: (page.items || []).map((row) => ({ id: row.id, name: row.name || "", position: row.position || 0 })) };
  });

export const saveFunctioningActivity = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().max(80).optional(),
      name: z.string().min(1).max(80),
      position: z.number().int().min(0).max(999).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = requireCaregiverAccess(await requireMember(base44, context.user, "observations", "edit"));
    const db = base44.asServiceRole.entities;

    if (data.id) {
      const existing = await db.FunctioningActivity.get(data.id).catch(() => null);
      if (!existing || existing.care_space_id !== access.space.id) throw fail(404, "That activity could not be found.");
      const saved = await db.FunctioningActivity.update(data.id, {
        name: data.name.trim(),
        position: data.position ?? existing.position ?? 0,
      });
      return { id: saved.id };
    }

    const saved = await db.FunctioningActivity.create({
      care_space_id: access.space.id,
      name: data.name.trim(),
      position: data.position ?? 0,
      active: true,
      created_by_name: access.member.full_name || "",
    });
    return { id: saved.id };
  });

export const removeFunctioningActivity = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = requireCaregiverAccess(await requireMember(base44, context.user, "observations", "edit"));
    const db = base44.asServiceRole.entities;
    const existing = await db.FunctioningActivity.get(data.id).catch(() => null);
    if (!existing || existing.care_space_id !== access.space.id) throw fail(404, "That activity could not be found.");
    await db.FunctioningActivity.update(data.id, { active: false });
    return { ok: true };
  });

/** Daily functioning history for every tracked activity, in a date range. */
export const listFunctioningLogs = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(rangeValidator)
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = requireCaregiverAccess(await requireMember(base44, context.user, "observations", "view"));
    const db = base44.asServiceRole.entities;

    const [activityPage, items] = await Promise.all([
      db.FunctioningActivity.filter({ care_space_id: access.space.id, active: true }, { sort: "position", limit: 50 }),
      (async () => {
        const rows = [];
        for await (const row of entityPages(
          db.FunctioningLog,
          { care_space_id: access.space.id, on_date: { $gte: data.from, $lte: data.to } },
          200,
          { sort: "-on_date" },
        )) {
          rows.push({
            id: row.id,
            activity_id: row.activity_id,
            on_date: row.on_date || "",
            status: row.status || "not_observed",
            note: row.note || "",
          });
        }
        return rows;
      })(),
    ]);

    return {
      activities: (activityPage.items || []).map((row) => ({ id: row.id, name: row.name || "", position: row.position || 0 })),
      items,
    };
  });

/** One log per activity per day; saving again updates it. */
export const saveFunctioningLog = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      activity_id: z.string().min(1).max(80),
      on_date: dateField,
      status: z.enum(["independent", "reminder", "assistance", "not_observed"]),
      note: z.string().max(300).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = requireCaregiverAccess(await requireMember(base44, context.user, "observations", "create"));
    const db = base44.asServiceRole.entities;

    const activity = await db.FunctioningActivity.get(data.activity_id).catch(() => null);
    if (!activity || activity.care_space_id !== access.space.id) throw fail(404, "That activity could not be found.");

    const existing = (
      await db.FunctioningLog.filter(
        { care_space_id: access.space.id, activity_id: data.activity_id, on_date: data.on_date },
        { limit: 1 },
      )
    )[0];

    const payload = {
      status: data.status,
      note: (data.note || "").trim(),
      created_by_name: access.member.full_name || "",
    };

    const saved = existing
      ? await db.FunctioningLog.update(existing.id, payload)
      : await db.FunctioningLog.create({
          care_space_id: access.space.id,
          activity_id: data.activity_id,
          on_date: data.on_date,
          ...payload,
        });

    return { id: saved.id };
  });
