import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";
import { requireActiveMember } from "@/lib/server/access.server";
import { normalizeSpokenReminder } from "@/lib/reminder-draft";
import { createPatientReminderRequest } from "@/lib/server/reminder-requests.server";

/**
 * The spoken companion's second tool: write down a reminder.
 *
 * It never saves a reminder. It writes an editable draft that belongs to the
 * signed-in person, and they save it themselves from the screen — the same
 * explicit confirmation every other reminder goes through. Permission is
 * enforced here, from the person's own membership, never from the request: if
 * they may not add reminders, the answer says a caregiver has to add it, and
 * nothing is written.
 */

const MAX_OPEN_DRAFTS = 3;
const trim = (value, limit) => (typeof value === "string" ? value.trim().slice(0, limit) : "");

export const Route = createFileRoute("/api/companion/reminder-draft")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      POST: async ({ context, request }) => {
        const base44 = context.getBase44();
        const body = await request.json().catch(() => null);
        if (!body || typeof body !== "object") {
          return Response.json({ status: "invalid_request", message: "A reminder needs a title and a time." }, { status: 400 });
        }

        let access;
        try {
          access = await requireActiveMember(base44, context.user);
        } catch (error) {
          return Response.json({ status: "not_allowed" }, { status: error?.status === 401 ? 401 : 403 });
        }

        const parsed = normalizeSpokenReminder(body);
        if (!parsed.ok) {
          return Response.json({ status: "needs_detail", question: parsed.question });
        }

        if (!access.can("reminders", "create") && access.role === "patient") {
          const wording = [parsed.draft.title, parsed.draft.time_of_day, parsed.draft.recurrence, parsed.draft.date].filter(Boolean).join(" · ");
          const result = await createPatientReminderRequest(base44, context.user, access, trim(body.said, 300) || wording);
          return Response.json({ status: !result.duplicate && !result.notified ? "notification_failed" : "requested", request_id: result.id, message: result.duplicate ? "That request is already waiting for your family." : result.notified ? "Your request is waiting for family review. The reminder is not saved yet." : "Your request was saved but family notification could not be confirmed. Please tell them directly." });
        }
        if (!access.can("reminders", "create")) {
          // Said plainly, so the companion can say it kindly. Nothing is written
          // and no permission is granted on the person's behalf.
          return Response.json({
            status: "caregiver_required",
            message: "I can't add reminders for you. Someone in your family needs to add this one.",
          });
        }

        const db = base44.asServiceRole.entities;
        const open = await db.ReminderDraft.filter(
          { care_space_id: access.space.id, user_id: context.user.id, status: "proposed" },
          { sort: "-created_date", limit: MAX_OPEN_DRAFTS + 2 },
        );
        const drafts = open.items || [];
        // Keep the screen calm: only the last few spoken drafts stay on offer.
        for (const older of drafts.slice(MAX_OPEN_DRAFTS - 1)) {
          await db.ReminderDraft.update(older.id, {
            status: "dismissed",
            resolved_at: new Date().toISOString(),
          });
        }

        const draft = await db.ReminderDraft.create({
          ...parsed.draft,
          care_space_id: access.space.id,
          user_id: context.user.id,
          member_id: access.member.id,
          created_by_name: access.member.full_name || access.member.email || "",
          source: "voice",
          status: "proposed",
          spoken_text: trim(body.said, 300),
        });

        return Response.json({
          status: "drafted",
          draft_id: draft.id,
          message: "I've written it down. It's on the screen now — please check it and save it yourself.",
        });
      },
    },
  },
});