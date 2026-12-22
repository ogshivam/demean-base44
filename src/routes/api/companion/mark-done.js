import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";
import { requireActiveMember } from "@/lib/server/access.server";
import { buildCompanionFacts } from "@/lib/server/companion-facts.server";
import { markReminderDone, markRoutineDone } from "@/lib/server/acknowledge.server";
import { matchTodayItem, todayTitles } from "@/lib/companion-facts";

/**
 * "I've taken my tablets."
 *
 * The one companion tool that commits a write rather than drafting one, and the
 * reason is in `docs/COMPANION-AGENT-PLAN.md` ADR-002: a person who has just
 * said this out loud will not then find a card and press it, so a draft leaves
 * the reminder unacknowledged and the family told nothing.
 *
 * What bounds it:
 *  - permission is the person's own `reminders.acknowledge` / `routines.acknowledge`;
 *  - the route builds today's reminders and routines **itself** and will only
 *    settle something on that list, so the model cannot acknowledge an item by
 *    claiming it saw one;
 *  - the match is exact, never fuzzy, and an ambiguous title is refused;
 *  - the existing due-time window and idempotency apply unchanged, shared with
 *    the Today screens through `acknowledge.server.js`;
 *  - the family is notified and the action is audited, so a wrong mark is
 *    visible and a caregiver can correct it.
 */

const trim = (value, limit) => (typeof value === "string" ? value.trim().slice(0, limit) : "");

export const Route = createFileRoute("/api/companion/mark-done")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      POST: async ({ context, request }) => {
        const base44 = context.getBase44();
        const body = await request.json().catch(() => null);
        const title = trim(body?.title, 120);
        if (!title) {
          return Response.json(
            { status: "needs_detail", question: "Which one would you like me to mark as done?" },
            { status: 400 },
          );
        }

        let access;
        try {
          access = await requireActiveMember(base44, context.user);
        } catch (error) {
          return Response.json({ status: "not_allowed" }, { status: error?.status === 401 ? 401 : 403 });
        }

        const db = base44.asServiceRole.entities;
        let facts;
        try {
          // The route's own read of this person's day. Never the model's word.
          ({ facts } = await buildCompanionFacts(access, db, ["today", "reminders"]));
        } catch {
          return Response.json({ status: "unavailable" }, { status: 500 });
        }

        const match = matchTodayItem(facts, title);
        if (!match) {
          // Hand back the real wording so the companion can offer it rather
          // than guess again.
          return Response.json({ status: "unknown_item", today: todayTitles(facts) });
        }
        if (match.ambiguous) {
          return Response.json({
            status: "needs_detail",
            question: "There is more than one of those today. Which time was it?",
          });
        }

        const resource = match.kind === "reminder" ? "reminders" : "routines";
        if (!access.can(resource, "acknowledge")) {
          return Response.json({
            status: "caregiver_required",
            message: "I can't mark that off for you. Someone in your family can do it in the app.",
          });
        }

        if (match.done) return Response.json({ status: "already_done", title: match.title });

        const row =
          match.kind === "reminder"
            ? await db.Reminder.get(match.id).catch(() => null)
            : await db.Routine.get(match.id).catch(() => null);
        // The id came from this route's own read a moment ago, so a miss here
        // means the record went away in between. Say so plainly.
        if (!row || row.care_space_id !== access.space.id) {
          return Response.json({ status: "unknown_item", today: todayTitles(facts) });
        }

        const result =
          match.kind === "reminder"
            ? await markReminderDone(base44, access, db, row)
            : await markRoutineDone(base44, access, db, row, { completion_source: "companion" });

        return Response.json({ status: result.status, title: match.title, kind: match.kind });
      },
    },
  },
});
