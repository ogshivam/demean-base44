import { createFileRoute } from "@tanstack/react-router";
import { zonedNow } from "@/lib/server/access.server";
import { notifyPerson } from "@/lib/server/notify.server";
import { authorizeDispatch } from "@/lib/server/dispatch-secret.server";
import { occursOn, reminderInCatchupWindow, snoozedReminderDue } from "@/lib/recurrence";

/** The same occurrence rule the Today screen uses, so the two never disagree. */
const isDueToday = (reminder, now) => occursOn(reminder, now.date);

/**
 * Scheduled reminder delivery. Each care space is resolved in its own time zone,
 * and a reminder already sent today is never sent a second time — so a repeated
 * or overlapping run cannot duplicate a notification.
 */
export const Route = createFileRoute("/api/reminders/dispatch")({
  server: {
    handlers: {
      POST: async ({ request, context }) => {
        // The scheduler is the only caller: a shared secret in a header is the
        // whole credential, and every refusal looks the same from outside.
        const authorization = await authorizeDispatch(request);
        if (!authorization.ok) {
          return Response.json({ error: authorization.error }, { status: authorization.status });
        }

        const base44 = context.getBase44();
        const db = base44.asServiceRole.entities;
        const spaces = await db.CareSpace.filter({}, { limit: 200 });

        let sent = 0;
        let considered = 0;
        let truncated = Boolean(spaces.has_more || (spaces.items || []).length >= 200);

        for (const space of spaces.items || []) {
          if (space.status === "archived" || !space.patient_user_id) continue;

          const now = zonedNow(space.timezone || "UTC");
          const page = await db.Reminder.filter(
            { care_space_id: space.id, active: true, archived: { $ne: true } },
            { limit: 200 },
          );
          if (page.has_more || (page.items || []).length >= 200) truncated = true;
          const due = (page.items || []).filter((reminder) => {
            if (reminder.last_delivered_on === now.date && !reminder.snoozed_until) return false;
            // Finished, put off or set aside for today: never ring again.
            if (reminder.last_acknowledged_on === now.date) return false;
            if (reminder.dismissed_on === now.date) return false;
            if (!isDueToday(reminder, now)) return false;
            if (reminder.snoozed_until) return snoozedReminderDue(reminder.snoozed_until, now.date, space.timezone || "UTC");
            return reminderInCatchupWindow(reminder.time_of_day, now.minutes);
          });
          considered += due.length;

          for (const reminder of due) {
            // The preview stays deliberately generic: a reminder's own words can
            // hold a medicine name or a private note, and a locked screen is not
            // the place for either.
            const result = await notifyPerson(base44, {
              careSpaceId: space.id,
              timeZone: space.timezone || "UTC",
              userId: space.patient_user_id,
              kind: "routine",
              title: "A gentle reminder",
              body: "Something for today is ready when you are.",
              url: "/patient/today",
              relatedId: reminder.id,
              bypassQuietHours: true,
            });
            if (result?.sent > 0) {
              await db.Reminder.update(reminder.id, { last_delivered_on: now.date, last_delivery_error: "", ...(reminder.snoozed_until ? { snoozed_until: "" } : {}) });
              sent += 1;
            } else {
              await db.Reminder.update(reminder.id, { last_delivery_error: String(result?.reason || "Delivery not confirmed.").slice(0, 200), last_delivery_attempt_on: now.date });
            }
          }
        }

        return Response.json({ ok: !truncated, considered, sent, ...(truncated ? { error: "Dispatch results may be incomplete; pagination is required." } : {}) }, { status: truncated ? 503 : 200 });
      },
    },
  },
});
