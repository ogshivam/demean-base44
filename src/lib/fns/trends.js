import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { entityPages } from "@/lib/entity-pages";
import { requireMember, zonedNow } from "@/lib/server/access.server";
import { windowBuckets } from "@/lib/trend-window";

const DAY = 24 * 60 * 60 * 1000;
const RECORDS_PER_WEEK = 24;

const iso = (time) => new Date(time).toISOString().slice(0, 10);
const shift = (date, days) => iso(new Date(`${date}T00:00:00Z`).getTime() + days * DAY);

function chartLabel(date) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`),
  );
}

/**
 * Plain counts for one care space over a selectable window, each bucket with
 * the records behind it so a caregiver can check the number rather than
 * trust it. Nothing is scored, rated or compared with anyone else.
 */
export const getCareTrends = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ days: z.union([z.literal(7), z.literal(30), z.literal(90)]).default(30) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "checkins", "view");
    const db = base44.asServiceRole.entities;
    const today = zonedNow(access.space.timezone || "UTC").date;
    const { bucketDays, bucketCount } = windowBuckets(data.days);
    // Buckets are whole weeks, so the oldest one can span a few days before
    // the window the caregiver picked; the records fetched for it are not.
    // "30 days" must mean 30 days of records, so the query is clipped to
    // exactly what was asked for, even though the display bucket is wider.
    const earliest = shift(today, -(data.days - 1));

    // One chart, four resources, four separate grants. Belonging to the care
    // space is not enough: a caregiver trusted with check-ins but not with the
    // memory library must not read memory titles out of a trend line. Each
    // series is fetched only if its own grant allows it, and the ones that are
    // not allowed are reported as unavailable rather than as zero.
    const mayRoutines = access.can("routines", "view");
    const mayMemories = access.can("memories", "view");

    const collect = async (entity, query, sort) => {
      const rows = [];
      for await (const row of entityPages(entity, query, 200, sort ? { sort } : undefined)) rows.push(row);
      return rows;
    };

    const spaceQuery = { care_space_id: access.space.id };
    const [logs, moods, chats, memories, routines, profilePage] = await Promise.all([
      mayRoutines ? collect(db.RoutineLog, { ...spaceQuery, on_date: { $gte: earliest } }) : [],
      collect(db.CheckIn, { ...spaceQuery, on_date: { $gte: earliest } }),
      collect(db.VoiceCheckIn, { ...spaceQuery, on_date: { $gte: earliest } }),
      mayMemories ? collect(db.Memory, { ...spaceQuery, archived: { $ne: true } }, "-created_date") : [],
      mayRoutines ? collect(db.Routine, { ...spaceQuery, archived: { $ne: true } }) : [],
      db.PatientProfile.filter(spaceQuery, { limit: 1 }),
    ]);

    const routineNames = new Map(routines.map((routine) => [routine.id, routine.name]));
    const profile = profilePage.items?.[0] || {};

    const weeks = Array.from({ length: bucketCount }, (_, index) => {
      const end = shift(today, -index * bucketDays);
      const start = shift(end, -(bucketDays - 1));
      return {
        start,
        end,
        label: `${chartLabel(start)} – ${chartLabel(end)}`,
        chart_label: chartLabel(start),
        routines: 0,
        checkins: 0,
        chats: 0,
        memories: 0,
        event_count: 0,
        records: [],
      };
    });

    const weekFor = (date) => weeks.find((week) => date >= week.start && date <= week.end);
    const add = (date, kind, label) => {
      const week = weekFor(date);
      if (!week) return;
      week[kind] += 1;
      week.event_count += 1;
      // The count above is never capped; only how many records are kept to
      // show the caregiver behind it. `records_truncated` says when there are
      // more than that, so the screen can say so instead of implying this is
      // everything.
      if (week.records.length < RECORDS_PER_WEEK) week.records.push({ date, kind, label });
    };

    for (const log of logs) {
      if (log.status !== "done") continue;
      add(log.on_date, "routines", routineNames.get(log.routine_id) || "A routine");
    }
    for (const row of moods) {
      if (row.shared === false) continue;
      add(row.on_date, "checkins", `Daily check-in · ${row.mood || "not said"}`);
    }
    for (const row of chats) {
      if (row.status === "skipped") continue;
      add(row.on_date, "chats", row.source === "live_call" ? "Spoken chat with the companion" : "Check-in chat");
    }
    for (const memory of memories) {
      const date = String(memory.created_date || "").slice(0, 10);
      if (date && date >= earliest) add(date, "memories", memory.title || "A memory");
    }

    for (const week of weeks) {
      week.records.sort((a, b) => String(b.date).localeCompare(String(a.date)));
      week.records_truncated = week.event_count > week.records.length;
    }

    const totals = weeks.reduce(
      (sum, week) => ({
        routines: sum.routines + week.routines,
        checkins: sum.checkins + week.checkins,
        chats: sum.chats + week.chats,
        memories: sum.memories + week.memories,
      }),
      { routines: 0, checkins: 0, chats: 0, memories: 0 },
    );

    return {
      today,
      days: data.days,
      who: (profile.preferred_name || profile.full_name || "").trim(),
      active_routines: routines.filter((routine) => routine.active !== false).length,
      weeks,
      totals,
      // So the screen can say "you do not have access to this" instead of
      // drawing a flat line that reads as "nothing happened".
      available: { routines: mayRoutines, checkins: true, chats: true, memories: mayMemories },
      has_any: totals.routines + totals.checkins + totals.chats + totals.memories > 0,
    };
  });