import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";
import { entityPages } from "@/lib/entity-pages";
import { settleStoryReviewNotice } from "@/lib/server/story-review-notice.server";
import { sendStoryReviewNotice } from "@/lib/server/story-review-delivery.server";

export const Route = createFileRoute("/api/stories/recover-review-notices")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      POST: async ({ context }) => {
        if (context.user.role !== "admin") return Response.json({ error: "not_allowed" }, { status: 403 });
        const base44 = context.getBase44();
        const db = base44.asServiceRole.entities;
        const cutoff = new Date(Date.now() - 120_000).toISOString();
        let recovered = 0;
        let failed = 0;
        for (const state of ["pending", "sending"]) {
          for await (const story of entityPages(db.Story, { review_notice_state: state, reviewed_at: { $lt: cutoff } }, 100)) {
            if (!story.review_notice_key || !story.contributor_user_id || !story.care_space_id) continue;
            try {
              const space = await db.CareSpace.get(story.care_space_id);
              if (!space || space.status === "archived") continue;
              const done = await settleStoryReviewNotice(db.Story, story, (row) => sendStoryReviewNotice(base44, space, row));
              if (done) recovered += 1;
              else failed += 1;
            } catch {
              failed += 1;
            }
          }
        }
        return Response.json({ ok: failed === 0, recovered, failed }, { status: failed ? 503 : 200 });
      },
    },
  },
});
