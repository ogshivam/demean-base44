import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";
import { dispatchDueReminders } from "@/lib/server/reminder-dispatch.server";

export const Route = createFileRoute("/api/reminders/dispatch-workflow")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      POST: async ({ context }) => {
        if (context.user.role !== "admin") return Response.json({ error: "not_allowed" }, { status: 403 });
        const result = await dispatchDueReminders(context.getBase44());
        return Response.json(result, { status: result.failed ? 503 : 200 });
      },
    },
  },
});
