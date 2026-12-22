import { createServerFn } from "@tanstack/react-start";
import { requireUser } from "@/lib/auth-middleware";
import { entityPages } from "@/lib/entity-pages";
import { requireMember, zonedNow } from "@/lib/server/access.server";

const DAY = 24 * 60 * 60 * 1000;
// Eight, because that is the window docs/PRD-COMPANION-AGENT.md specifies and
// its acceptance criterion checks. Six was a transcription slip.
const WEEK_COUNT = 8;
const RECORDS_PER_WEEK = 24;

const iso = (time) => new Date(time).toISOString().slice(0, 10);
const shift = (date, days) => iso(new Date(`${date}T00:00:00Z`).getTime() + days * DAY);

function chartLabel(date) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`),
  );
}

/**
 * Eight weeks of plain counts for one care space, each with the records behind
 * them so a caregiver can check the number rather than trust it. Nothing is
 * scored, rated or compared with anyone else.
 */
export const getCareTrends = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "checkins", "view");
    const db = base44.asServiceRole.entities;
    const today = zonedNow(access.space.timezone || "UTC").date;
    const earliest = shift(today, -(WEEK_COUNT * 7 - 1));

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

    const weeks = Array.from({ length: WEEK_COUNT }, (_, index) => {
      const end = shift(today, -index * 7);
      const start = shift(end, -6);
      return {
        start,
        end,
        label: `${chartLabel(start)} – ${chartLabel(end)}`,
        chart_label: chartLabel(start),
        routines: 0,
        checkins: 0,
        chats: 0,
        memories: 0,
        records: [],
      };
    });

    const weekFor = (date) => weeks.find((week) => date >= week.start && date <= week.end);
    const add = (date, kind, label) => {
      const week = weekFor(date);
      if (!week) return;
      week[kind] += 1;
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

    for (const week of weeks) week.records.sort((a, b) => String(b.date).localeCompare(String(a.date)));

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