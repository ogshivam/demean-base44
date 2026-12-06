import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";
import { dispatchDueReminders } from "@/lib/server/reminder-dispatch.server";

export const Route = createFileRoute("/api/reminders/dispatch-workflow")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      POST: async ({ context }) => {
        if (context.user.role !== "admin") return Response.json({ error: "not_allowed" }, { status: 403 });
        return Response.json(await dispatchDueReminders(context.getBase44()));
      },
    },
  },
});
