import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { entityPages } from "@/lib/entity-pages";
import { scheduledOn } from "@/lib/scheduled-today";
import { requireMember, zonedNow } from "@/lib/server/access.server";

const DAY = 24 * 60 * 60 * 1000;

const shift = (date, days) => new Date(new Date(`${date}T00:00:00Z`).getTime() + days * DAY).toISOString().slice(0, 10);

function countBy(rows, test) {
  return rows.filter(test).length;
}

/**
 * Care engagement: plain counts of what happened, compared with this same
 * person's own previous week. Nothing here scores, predicts or judges.
 */
export const getEngagement = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "checkins", "view");
    const db = base44.asServiceRole.entities;
    const today = zonedNow(access.space.timezone || "UTC").date;
    const weekStart = shift(today, -6);
    const previousStart = shift(today, -13);

    // Routines are a separate grant from check-ins; a caregiver trusted with
    // one is not automatically trusted with the other, and this screen reads
    // both. What is not granted is not fetched and not counted.
    const mayRoutines = access.can("routines", "view");

    const collect = async (entity, query) => {
      const rows = [];
      for await (const row of entityPages(entity, query)) rows.push(row);
      return rows;
    };

    const [checkInPage, moodPage, logPage, routinePage, notePage, profilePage] = await Promise.all([
      collect(db.VoiceCheckIn, { care_space_id: access.space.id, on_date: { $gte: previousStart } }),
      collect(db.CheckIn, { care_space_id: access.space.id, on_date: { $gte: previousStart } }),
      mayRoutines ? collect(db.RoutineLog, { care_space_id: access.space.id, on_date: { $gte: weekStart } }) : [],
      mayRoutines
        ? collect(db.Routine, { care_space_id: access.space.id, archived: { $ne: true }, active: true })
        : [],
      db.EngagementObservation.filter({ care_space_id: access.space.id }, { limit: 50 }),
      db.PatientProfile.filter({ care_space_id: access.space.id }, { limit: 1 }),
    ]);

    const checkIns = checkInPage;
    const moods = moodPage;
    const logs = logPage;
    // Only the routines actually due today. An active Monday routine is not a
    // missed routine on a Thursday, and counting it as one made every midweek
    // day read as neglect.
    const routines = scheduledOn(routinePage, zonedNow(access.space.timezone || "UTC").weekday);
    const notes = notePage.items || [];
    const profile = profilePage.items?.[0] || {};
    const who = (profile.preferred_name || profile.full_name || "").trim() || "The person you care for";

    const thisWeek = checkIns.filter((row) => row.on_date >= weekStart);
    const lastWeek = checkIns.filter((row) => row.on_date < weekStart);
    const completedThis = countBy(thisWeek, (row) => row.status !== "skipped");
    const completedLast = countBy(lastWeek, (row) => row.status !== "skipped");
    const skippedThis = countBy(thisWeek, (row) => row.status === "skipped");
    const followups = checkIns.filter((row) => row.followup_requested === true && !row.reviewed_at);

    const markedIds = new Set(logs.filter((log) => log.on_date === today && (log.status === "done" || log.status === "snoozed")).map((log) => log.routine_id));
    const scheduledIds = new Set(routines.map((routine) => routine.id));
    const doneToday = new Set(logs.filter((log) => log.on_date === today && log.status === "done" && scheduledIds.has(log.routine_id)).map((log) => log.routine_id)).size;
    const snoozedToday = new Set(logs.filter((log) => log.on_date === today && log.status === "snoozed" && scheduledIds.has(log.routine_id)).map((log) => log.routine_id)).size;
    const unmarkedToday = routines.filter((routine) => !markedIds.has(routine.id)).length;
    const moodsThisWeek = moods.filter((row) => row.on_date >= weekStart && row.shared !== false);

    const draft = [];
    if (completedThis || completedLast) {
      draft.push({
        key: "checkins_completed",
        text:
          completedThis === completedLast
            ? `${who} completed ${completedThis} check-in${completedThis === 1 ? "" : "s"} this week, the same as the week before.`
            : `${who} completed ${completedThis} check-in${completedThis === 1 ? "" : "s"} this week, and ${completedLast} the week before.`,
        detail: `Completed check-ins from ${weekStart} to ${today}: ${completedThis}. From ${previousStart} to ${shift(weekStart, -1)}: ${completedLast}.`,
      });
    }
    if (skippedThis) {
      draft.push({
        key: "checkins_skipped",
        text: `${skippedThis} check-in${skippedThis === 1 ? " was" : "s were"} set aside this week.`,
        detail: `Recorded as "not today" between ${weekStart} and ${today}.`,
      });
    }
    if (followups.length) {
      draft.push({
        key: "followups_waiting",
        text: `${followups.length} request${followups.length === 1 ? "" : "s"} for a hand ${followups.length === 1 ? "is" : "are"} still open.`,
        detail: `Check-ins where help was asked for and no caregiver has replied yet.`,
      });
    }
    if (routines.length) {
      draft.push({
        key: "routines_unmarked",
        text: `${unmarkedToday} routine${unmarkedToday === 1 ? "" : "s"} ${unmarkedToday === 1 ? "has" : "have"} not been marked complete yet today.`,
        detail: `${routines.length} routines scheduled for today; ${doneToday} marked done and ${snoozedToday} snoozed.`,
      });
    }
    if (moodsThisWeek.length) {
      draft.push({
        key: "mood_shared",
        text: `${moodsThisWeek.length} daily check-in${moodsThisWeek.length === 1 ? " was" : "s were"} shared this week.`,
        detail: `Shared daily check-ins from ${weekStart} to ${today}.`,
      });
    }

    const byKey = new Map(notes.map((note) => [note.key, note]));
    const observations = draft.map((item) => {
      const note = byKey.get(item.key);
      return {
        ...item,
        dismissed: note?.dismissed === true,
        context_note: note?.context_note || "",
      };
    });

    return {
      today,
      observations,
      counts: {
        completed_this_week: completedThis,
        completed_last_week: completedLast,
        skipped_this_week: skippedThis,
        followups_waiting: followups.length,
        routines_unmarked_today: unmarkedToday,
      },
    };
  });

export const dismissObservation = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ key: z.string().min(1).max(60), dismissed: z.boolean() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "checkins", "update");
    const db = base44.asServiceRole.entities;

    const rows = await db.EngagementObservation.filter(
      { care_space_id: access.space.id, key: data.key },
      { limit: 1 },
    );
    const record = {
      care_space_id: access.space.id,
      key: data.key,
      dismissed: data.dismissed,
      updated_by_name: access.member.full_name || "",
      updated_at: new Date().toISOString(),
    };
    const existing = rows.items?.[0];
    if (existing) await db.EngagementObservation.update(existing.id, record);
    else await db.EngagementObservation.create(record);
    return { ok: true };
  });

export const saveObservationContext = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ key: z.string().min(1).max(60), note: z.string().max(500) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "checkins", "update");
    const db = base44.asServiceRole.entities;

    const rows = await db.EngagementObservation.filter(
      { care_space_id: access.space.id, key: data.key },
      { limit: 1 },
    );
    const record = {
      care_space_id: access.space.id,
      key: data.key,
      context_note: data.note.trim(),
      updated_by_name: access.member.full_name || "",
      updated_at: new Date().toISOString(),
    };
    const existing = rows.items?.[0];
    if (existing) await db.EngagementObservation.update(existing.id, record);
    else await db.EngagementObservation.create(record);
    return { ok: true };
  });
