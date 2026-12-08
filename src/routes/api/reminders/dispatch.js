import { createFileRoute } from "@tanstack/react-router";
import { authorizeDispatch } from "@/lib/server/dispatch-secret.server";
import { dispatchDueReminders } from "@/lib/server/reminder-dispatch.server";

export const Route = createFileRoute("/api/reminders/dispatch")({
  server: {
    handlers: {
      POST: async ({ request, context }) => {
        const authorization = await authorizeDispatch(request);
        if (!authorization.ok) return Response.json({ error: authorization.error }, { status: authorization.status });
        const result = await dispatchDueReminders(context.getBase44());
        return Response.json(result, { status: result.failed ? 503 : 200 });
      },
    },
  },
});
