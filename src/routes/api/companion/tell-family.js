import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";
import { requireActiveMember } from "@/lib/server/access.server";
import { tellFamily } from "@/lib/server/tell-family.server";

/**
 * The companion keeps its promise.
 *
 * `companion-persona.js` tells the person, in both the spoken and the written
 * persona, that it will tell their family — and until now it had no tool that
 * could. This is that tool, over the same path the Today screen's "ask for
 * help" button already uses.
 *
 * It notifies the people already trusted with this care space and writes
 * nothing into a care record: what someone says in a conversation stays theirs
 * unless they choose to keep it. It is never automatic. The agent instructions
 * require the person to ask, and §9.3 of the PRD still stands — a person who
 * says they feel unwell or frightened gets one calm reply and an *offer*, never
 * an alert sent on their behalf and never an emergency service.
 */

export const Route = createFileRoute("/api/companion/tell-family")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      POST: async ({ context, request }) => {
        const base44 = context.getBase44();
        const body = await request.json().catch(() => null);
        const message = typeof body?.message === "string" ? body.message.trim().slice(0, 160) : "";
        if (!message) {
          return Response.json(
            { status: "needs_detail", question: "What would you like me to tell them?" },
            { status: 400 },
          );
        }

        let access;
        try {
          access = await requireActiveMember(base44, context.user);
        } catch (error) {
          return Response.json({ status: "not_allowed" }, { status: error?.status === 401 ? 401 : 403 });
        }

        const result = await tellFamily(base44, access, { label: message, kind: "companion" });
        return result.ok
          ? Response.json({ status: "told", message: "I've let your family know." })
          : Response.json({ status: "needs_detail", question: "What would you like me to tell them?" });
      },
    },
  },
});
