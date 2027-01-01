import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";
import { publishDue } from "@/lib/server/library.server";

/**
 * What the scheduled publication workflow calls, on the same pattern as the
 * reminder dispatch route: signed-in callers only, administrators only, and no
 * work at all unless an administrator has switched scheduled publishing on.
 *
 * The workflow that would call this is **not created**. It is described in
 * `docs/CARE_LIBRARY.md` for the owner to create in the builder, because the
 * Base44 CLI can push entities but can only inspect workflows. Until somebody
 * creates it and somebody else turns the switch on, this route answers
 * `{ skipped: "disabled" }` and touches nothing.
 *
 * It spends no AI credits. Publishing copies approved text into a snapshot; no
 * judgement is made here and no model is called.
 */
export const Route = createFileRoute("/api/library/publish-due")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      POST: async ({ context }) => {
        if (context.user.role !== "admin") return Response.json({ error: "not_allowed" }, { status: 403 });
        const result = await publishDue(context.getBase44().asServiceRole.entities);
        return Response.json(result, { status: 200 });
      },
    },
  },
});
