import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";
import { expireAllVoiceSessions } from "@/lib/server/voice-session-expiry";

export const Route = createFileRoute("/api/companion/reconcile-sessions")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      POST: async ({ context }) => {
        if (context.user.role !== "admin") return Response.json({ error: "not_allowed" }, { status: 403 });
        const count = await expireAllVoiceSessions(context.getBase44().asServiceRole.entities.AgentSession);
        return Response.json({ ok: true, expired: count });
      },
    },
  },
});
