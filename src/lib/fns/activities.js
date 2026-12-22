import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { audit, fail, requireActiveMember, requireMember } from "@/lib/server/access.server";
import { ACTIVITIES_CONSENT_SCOPE, ACTIVITY_TYPES, getActivityType } from "@/lib/activities";

const ACTIVITY_KEYS = ACTIVITY_TYPES.map((item) => item.key);
const MAX_RESPONSES = 10;
const RESPONSE_MAX = 400;

/**
 * Currently granted consent for the activities scope: the newest record for
 * this exact scope that nothing has withdrawn. Mirrors how listConsent in
 * access.js derives "current" from the append-only history, without
 * importing that module's server function.
 */
async function activeConsent(db, careSpaceId) {
  const records = await db.ConsentRecord.filter(
    { care_space_id: careSpaceId, scope: ACTIVITIES_CONSENT_SCOPE },
    { sort: "-created_date", limit: 50 },
  );
  const rows = records.items || [];
  const withdrawnIds = new Set(rows.filter((row) => row.supersedes_id).map((row) => row.supersedes_id));
  return rows.find((row) => row.granted !== false && !row.supersedes_id && !withdrawnIds.has(row.id)) || null;
}

/**
 * The catalogue, and whether this person may take part right now. Any active
 * member may see what activities exist — the hub shows a calm "ask your
 * family" message rather than a hard error when `can_participate` is false,
 * so an existing caregiver who has not yet been granted the new `activities`
 * permission still gets a useful screen instead of a 403.
 */
export const getActivityOptions = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    const db = base44.asServiceRole.entities;
    const consent = await activeConsent(db, access.space.id);
    return {
      items: ACTIVITY_TYPES.map(({ key, label, description, icon, responseModes, adaLed }) => ({
        key,
        label,
        description,
        icon,
        responseModes,
        adaLed: adaLed === true,
      })),
      can_participate: access.can("activities", "create"),
      consent_confirmed: !!consent,
    };
  });

/** A small, rotating set of the patient's own photographs — reusing Moments' rules. */
export const getActivityPhotoSet = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "view");
    const db = base44.asServiceRole.entities;
    const memoryPage = await db.Memory.filter(
      { care_space_id: access.space.id, archived: { $ne: true }, visibility: { $ne: "caregiver" }, moment_excluded: { $ne: true } },
      { limit: 60 },
    );
    const memories = memoryPage.items || [];
    const ids = memories.map((memory) => memory.id);
    const assetPage = ids.length
      ? await db.MemoryAsset.filter(
          { care_space_id: access.space.id, memory_id: { $in: ids }, kind: "image", archived: { $ne: true } },
          { limit: 200 },
        )
      : { items: [] };

    const cover = new Map();
    for (const asset of assetPage.items || []) {
      if (!asset.file_uri) continue;
      const held = cover.get(asset.memory_id);
      if (!held || (asset.position ?? 0) < (held.position ?? 0)) cover.set(asset.memory_id, asset);
    }

    const items = memories
      .filter((memory) => cover.has(memory.id))
      .map((memory) => ({
        id: memory.id,
        title: memory.title,
        place: memory.place || "",
        people: (memory.people || []).slice(0, 4),
        cover_asset_id: cover.get(memory.id).id,
      }));

    return { items };
  });

/** One active routine's steps, in their familiar order; the player shuffles them for the game. */
export const getActivityRoutine = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "routines", "view");
    const db = base44.asServiceRole.entities;
    const page = await db.Routine.filter({ care_space_id: access.space.id, archived: { $ne: true }, active: true }, { limit: 20 });
    const candidates = (page.items || []).filter((routine) => (routine.steps || []).length >= 3);
    if (!candidates.length) return { routine: null };
    const routine = candidates[0];
    return {
      routine: {
        id: routine.id,
        name: routine.name,
        steps: (routine.steps || []).map((step) => step.label).filter(Boolean),
      },
    };
  });

/** "I'm taking part" — the start of an activity, gated on recorded consent. */
export const startActivitySession = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      activity_key: z.enum(ACTIVITY_KEYS),
      difficulty: z.enum(["easier", "usual", "more"]),
      response_mode: z.enum(["voice", "touch", "mixed"]),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "activities", "create");
    const type = getActivityType(data.activity_key);
    if (!type) throw fail(400, "That activity is not available.");
    const db = base44.asServiceRole.entities;

    const consent = await activeConsent(db, access.space.id);
    if (!consent) {
      throw fail(403, "A caregiver needs to confirm consent for activities before they can start.");
    }

    const session = await db.ActivitySession.create({
      care_space_id: access.space.id,
      member_id: access.member.id,
      activity_key: data.activity_key,
      activity_label: type.label,
      difficulty: data.difficulty,
      response_mode: data.response_mode,
      participated: true,
      completed: false,
      stopped_early: false,
      hint_offered: false,
      assistance_given: "none",
      responses: [],
      consent_id: consent.id,
      started_at: new Date().toISOString(),
      created_by_name: access.member.full_name || access.member.email || "",
    });

    await audit(base44, access, {
      action: "activity.started",
      resource_type: "activity_session",
      resource_id: session.id,
      summary: `Started "${type.label}"`,
    });

    return { id: session.id };
  });

async function ownSession(db, access, sessionId) {
  const session = await db.ActivitySession.get(sessionId).catch(() => null);
  if (!session || session.care_space_id !== access.space.id) throw fail(404, "That activity session could not be found.");
  return session;
}

/** A hint was offered — recorded once, never counted. */
export const recordActivityHint = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ session_id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "activities", "create");
    const db = base44.asServiceRole.entities;
    const session = await ownSession(db, access, data.session_id);
    if (!session.hint_offered) await db.ActivitySession.update(session.id, { hint_offered: true });
    return { ok: true };
  });

/** A spoken or typed response, kept as the patient's own words — never graded. */
export const addActivityResponse = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ session_id: z.string().min(1).max(80), response: z.string().min(1).max(RESPONSE_MAX) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "activities", "create");
    const db = base44.asServiceRole.entities;
    const session = await ownSession(db, access, data.session_id);
    const responses = [...(session.responses || []), data.response.trim()].slice(-MAX_RESPONSES);
    await db.ActivitySession.update(session.id, { responses });
    return { ok: true };
  });

/** Finishing, at any point — completed or stopped, both are a real ending, never a failure. */
export const finishActivitySession = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      session_id: z.string().min(1).max(80),
      outcome: z.enum(["completed", "stopped"]),
      assistance_given: z.enum(["none", "prompted", "guided", "full"]).default("none"),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "activities", "create");
    const db = base44.asServiceRole.entities;
    const session = await ownSession(db, access, data.session_id);

    await db.ActivitySession.update(session.id, {
      completed: data.outcome === "completed",
      stopped_early: data.outcome === "stopped",
      assistance_given: data.assistance_given,
      ended_at: new Date().toISOString(),
    });

    await audit(base44, access, {
      action: data.outcome === "completed" ? "activity.completed" : "activity.stopped",
      resource_type: "activity_session",
      resource_id: session.id,
      summary: data.outcome === "completed" ? `Finished "${session.activity_label}"` : `Stopped "${session.activity_label}" early — that's all right`,
    });

    return { ok: true };
  });
