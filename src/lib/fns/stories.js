import { createServerFn } from "@tanstack/react-start";
import { requireOwnedUploads } from "@/lib/server/private-upload.server";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import {
  audit,
  fail,
  notifyMembers,
  requireActiveMember,
  requireMember,
  signFiles,
} from "@/lib/server/access.server";
import { settleStoryReviewNotice } from "@/lib/server/story-review-notice.server";
import { sendStoryReviewNotice } from "@/lib/server/story-review-delivery.server";

const AssetInput = z.object({
  file_uri: z.string().min(1).max(800),
  kind: z.enum(["image", "audio"]),
  caption: z.string().max(200).optional(),
});

/**
 * A contributor sees only their own submissions. Anyone with `stories.review`
 * sees everything in the care space — and nothing outside it.
 */
export const listStories = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    const db = base44.asServiceRole.entities;

    const canReview = access.can("stories", "review");
    const canShare = access.can("stories", "create");
    if (!canReview && !canShare) throw fail(403, "You do not have access to family stories.");

    const query = canReview
      ? { care_space_id: access.space.id }
      : { care_space_id: access.space.id, contributor_member_id: access.member.id };

    const rows = (await db.Story.filter(query, { sort: "-created_date", limit: 100 })).items || [];
    const ids = rows.map((row) => row.id);
    const assets = ids.length
      ? (await db.StoryAsset.filter({ care_space_id: access.space.id, story_id: { $in: ids } }, { limit: 800 })).items || []
      : [];
    const urls = await signFiles(
      base44,
      assets.filter((asset) => asset.file_uri).map((asset) => ({ key: asset.id, uri: asset.file_uri })),
    );

    return {
      can_review: canReview,
      can_share: canShare,
      items: rows.map((row) => ({
        id: row.id,
        title: row.title || "",
        body: row.body || "",
        memory_date: row.memory_date || "",
        people: row.people || [],
        place: row.place || "",
        status: row.status || "needs_review",
        review_note: row.review_note || "",
        contributor_name: row.contributor_name || "",
        reviewed_by_name: row.reviewed_by_name || "",
        reviewed_at: row.reviewed_at || "",
        published_memory_id: row.published_memory_id || "",
        created_date: row.created_date,
        assets: assets
          .filter((asset) => asset.story_id === row.id)
          .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
          .map((asset) => ({
            id: asset.id,
            kind: asset.kind || "image",
            caption: asset.caption || "",
            url: urls[asset.id] || "",
          })),
      })),
    };
  });

export const createStory = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      title: z.string().min(1).max(120),
      body: z.string().min(1).max(6000),
      memory_date: z.string().max(20).optional(),
      people: z.array(z.string().max(60)).max(12).optional(),
      place: z.string().max(120).optional(),
      assets: z.array(AssetInput).max(8).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "stories", "create");
    const db = base44.asServiceRole.entities;
    const assets = data.assets || [];
    await requireOwnedUploads(db, access, context.user, "story", assets.map((asset) => asset.file_uri));

    const story = await db.Story.create({
      care_space_id: access.space.id,
      title: data.title.trim(),
      body: data.body.trim(),
      memory_date: data.memory_date || "",
      people: (data.people || []).map((person) => person.trim()).filter(Boolean),
      place: (data.place || "").trim(),
      contributor_member_id: access.member.id,
      contributor_user_id: access.member.user_id || context.user.id,
      contributor_name: access.member.full_name || access.member.email || "A relative",
      contributor_email: access.member.email || "",
      status: "needs_review",
      asset_count: assets.length,
    });

    if (assets.length) {
      await db.StoryAsset.bulkCreate(
        assets.map((asset, index) => ({
          care_space_id: access.space.id,
          story_id: story.id,
          file_uri: asset.file_uri,
          kind: asset.kind,
          caption: asset.caption || "",
          position: index,
        })),
      );
    }

    await audit(base44, access, {
      action: "story.submitted",
      resource_type: "story",
      resource_id: story.id,
      summary: `${story.contributor_name} shared a story: ${story.title}`,
    });

    await notifyMembers(base44, access, {
      resource: "stories",
      action: "review",
      title: "A new story is waiting",
      body: `${story.contributor_name} shared “${story.title}”.`,
      kind: "general",
      related_id: story.id,
    });

    return { id: story.id };
  });

export const resubmitStory = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1).max(80), title: z.string().trim().min(1).max(120), body: z.string().trim().min(1).max(6000) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "stories", "create");
    const db = base44.asServiceRole.entities;
    const story = await db.Story.get(data.id).catch(() => null);
    if (!story || story.care_space_id !== access.space.id || story.contributor_member_id !== access.member.id) throw fail(404, "That story could not be found.");
    if (story.status !== "returned") throw fail(409, "This story is no longer waiting for changes.");
    const result = await db.Story.updateMany({ id: story.id, care_space_id: access.space.id, contributor_member_id: access.member.id, status: "returned" }, {
      title: data.title, body: data.body, status: "needs_review", review_note: "", reviewed_at: "", reviewed_by_name: "", review_notice_state: "", review_notice_key: "", review_notice_claim: "",
    });
    if (!result?.updated) throw fail(409, "This story changed. Please refresh and try again.");
    await audit(base44, access, { action: "story.resubmitted", resource_type: "story", resource_id: story.id, summary: "A story was resubmitted for review" });
    await notifyMembers(base44, access, { resource: "stories", action: "review", title: "A story is ready for another review", body: "A family member updated a story.", kind: "general", related_id: story.id });
    return { ok: true };
  });

/**
 * Approving publishes a memory built from the story, with its photographs and
 * recordings. Nothing a relative wrote becomes a memory until this runs, and the
 * text is copied exactly — no AI adds or changes a personal detail.
 */
export const reviewStory = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().min(1).max(80),
      action: z.enum(["approve", "return", "reject"]),
      note: z.string().max(1000).optional(),
      edits: z
        .object({
          title: z.string().min(1).max(120).optional(),
          body: z.string().min(1).max(6000).optional(),
          memory_date: z.string().max(20).optional(),
          people: z.array(z.string().max(60)).max(12).optional(),
          place: z.string().max(120).optional(),
        })
        .optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "stories", "review");
    const db = base44.asServiceRole.entities;

    const story = await db.Story.get(data.id).catch(() => null);
    if (!story || story.care_space_id !== access.space.id) throw fail(404, "That story could not be found.");
    if (story.status === "approved") throw fail(400, "That story has already been published.");

    const reviewer = access.member.full_name || access.member.email || "A caregiver";
    const now = new Date().toISOString();
    const note = (data.note || "").trim();
    const notice = story.contributor_user_id ? { review_notice_state: "pending", review_notice_key: crypto.randomUUID(), review_notice_claim: "", review_notice_claimed_at: "", review_notice_error: "" } : {};
    const sendReviewNotice = (row) => sendStoryReviewNotice(base44, access.space, row);

    if (data.action !== "approve") {
      if (!note) {
        throw fail(
          400,
          data.action === "return"
            ? "Please add a short note so they know what to change."
            : "Please add a short note so they know why.",
        );
      }
      const status = data.action === "return" ? "returned" : "rejected";
      await db.Story.update(story.id, {
        status,
        review_note: note,
        reviewed_by_name: reviewer,
        reviewed_at: now,
        ...notice,
      });
      await audit(base44, access, {
        action: `story.${status}`,
        resource_type: "story",
        resource_id: story.id,
        summary: `${reviewer} ${status === "returned" ? "returned" : "declined"} “${story.title}”`,
      });
      if (story.contributor_user_id) await settleStoryReviewNotice(db.Story, { ...story, ...notice }, sendReviewNotice).catch(() => {});
      return { ok: true, status };
    }

    const edits = data.edits || {};
    const title = (edits.title || story.title || "").trim();
    const body = (edits.body || story.body || "").trim();
    if (!title || !body) throw fail(400, "A published memory needs a title and a story.");

    const memoryDate = edits.memory_date ?? story.memory_date ?? "";
    const people = edits.people || story.people || [];
    const place = edits.place ?? story.place ?? "";

    const assets = (await db.StoryAsset.filter({ care_space_id: access.space.id, story_id: story.id }, { limit: 8 })).items || [];
    const cover = assets.find((asset) => asset.kind !== "audio");

    const memory = await db.Memory.create({
      care_space_id: access.space.id,
      title,
      body,
      memory_date: memoryDate,
      people,
      place,
      era: "",
      tags: [],
      cover_file_uri: cover?.file_uri || "",
      ai_generated: false,
      created_by_name: `${story.contributor_name || "A relative"} (shared by a relative)`,
      created_by_id: story.contributor_user_id || "",
    });

    if (assets.length) {
      await db.MemoryAsset.bulkCreate(
        assets.map((asset, index) => ({
          care_space_id: access.space.id,
          memory_id: memory.id,
          file_uri: asset.file_uri,
          kind: asset.kind || "image",
          caption: asset.caption || "",
          position: asset.position ?? index,
        })),
      );
    }

    await db.Story.update(story.id, {
      title,
      body,
      memory_date: memoryDate,
      people,
      place,
      status: "approved",
      review_note: note,
      reviewed_by_name: reviewer,
      reviewed_at: now,
      published_memory_id: memory.id,
      ...notice,
    });

    await audit(base44, access, {
      action: "story.approved",
      resource_type: "story",
      resource_id: story.id,
      summary: `${reviewer} published “${title}” to the memory library`,
    });

    if (story.contributor_user_id) await settleStoryReviewNotice(db.Story, { ...story, ...notice }, sendReviewNotice).catch(() => {});
    return { ok: true, status: "approved", memory_id: memory.id };
  });
