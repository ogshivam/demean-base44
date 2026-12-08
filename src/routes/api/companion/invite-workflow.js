import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";
import { sendTalkInvitations } from "@/lib/server/talk-invite.server";

/**
 * The scheduler's door. Admin only, exactly like the reminder dispatch route:
 * a workflow runs as the app, and nobody else may make every care space send
 * an invitation.
 */
export const Route = createFileRoute("/api/companion/invite-workflow")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      POST: async ({ context }) => {
        if (context.user.role !== "admin") return Response.json({ error: "not_allowed" }, { status: 403 });
        const result = await sendTalkInvitations(context.getBase44());
        return Response.json(result, { status: result.failed ? 503 : 200 });
      },
    },
  },
});
