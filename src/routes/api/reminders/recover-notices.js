import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";
import { settleReminderNotice } from "@/lib/server/reminder-creation.server";
import { notifyPerson } from "@/lib/server/notify.server";

export const Route = createFileRoute("/api/reminders/recover-notices")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      POST: async ({ context }) => {
        if (context.user.role !== "admin") return Response.json({ error: "not_allowed" }, { status: 403 });
        const base44 = context.getBase44();
        const db = base44.asServiceRole.entities;
        const cutoff = new Date(Date.now() - 120000).toISOString();
        const oldest = new Date(Date.now() - 86400000).toISOString();
        const pages = await Promise.all(["pending", "sending"].map((state) => db.Reminder.filter(
          { creation_notice_state: state, archived: { $ne: true }, created_date: { $gte: oldest, $lt: cutoff } },
          { sort: "created_date", limit: 50 },
        )));
        let recovered = 0;
        let failed = 0;
        for (const reminder of pages.flatMap((page) => page.items || [])) {
          if (!reminder.creation_request_key || !reminder.care_space_id) continue;
          try {
            const space = await db.CareSpace.get(reminder.care_space_id);
            if (!space || space.status === "archived" || !space.patient_user_id) continue;
            const done = await settleReminderNotice(db, reminder.creation_request_key, reminder, async (row) => {
              const result = await notifyPerson(base44, {
                careSpaceId: space.id, timeZone: space.timezone || "UTC", userId: space.patient_user_id,
                kind: "routine", title: "Demean", body: "A reminder has been added. Open Demean to see it.",
                relatedId: row.id, url: "/patient/today", deduplicate: true,
              });
              if (result.failed > 0) throw new Error("Reminder notification delivery failed.");
            });
            if (done) recovered += 1;
            else failed += 1;
          } catch {
            failed += 1;
          }
        }
        return Response.json({ ok: failed === 0, recovered, failed }, { status: failed ? 503 : 200 });
      },
    },
  },
});
