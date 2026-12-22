import { createServerFn } from "@tanstack/react-start";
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
import { notifyPerson } from "@/lib/server/notify.server";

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

export const updateStory = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1).max(80), title: z.string().trim().min(1).max(120), body: z.string().trim().min(1).max(6000) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "stories", "create");
    const db = base44.asServiceRole.entities;
    const result = await db.Story.updateMany(
      { id: data.id, care_space_id: access.space.id, contributor_member_id: access.member.id, status: "returned" },
      { $set: { title: data.title, body: data.body, status: "needs_review", review_note: "", reviewed_by_name: "", reviewed_at: "" } },
    );
    if (!result.updated) throw fail(409, "This story cannot be resubmitted. Please refresh and try again.");
    await audit(base44, access, { action: "story.resubmitted", resource_type: "story", resource_id: data.id, summary: "A family story was resubmitted" });
    await notifyMembers(base44, access, { resource: "stories", action: "review", title: "A story is ready for review", body: "A family member updated a story.", kind: "general", related_id: data.id });
    return { ok: true };
  });

/** Everyone asked for something sees their own asks; a reviewer sees them all. */
export const listStoryRequests = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    const db = base44.asServiceRole.entities;

    const canReview = access.can("stories", "review");
    const query = canReview
      ? { care_space_id: access.space.id }
      : { care_space_id: access.space.id, target_member_id: access.member.id };

    const [rows, members] = await Promise.all([
      db.StoryRequest.filter(query, { sort: "-created_date", limit: 100 }).then((page) => page.items || []),
      canReview ? db.Member.filter({ care_space_id: access.space.id, status: "active" }, { limit: 50 }) : Promise.resolve({ items: [] }),
    ]);
    return {
      can_request: access.can("stories", "request"),
      members: (members.items || [])
        .filter((member) => member.role !== "patient")
        .map((member) => ({ id: member.id, name: member.full_name || member.email || "A relative" })),
      items: rows.map((row) => ({
        id: row.id,
        title: row.title,
        note: row.note || "",
        kind: row.kind || "story",
        status: row.status || "open",
        target_name: row.target_name || "",
        requested_by_name: row.requested_by_name || "",
        decline_note: row.decline_note || "",
        fulfilled_story_id: row.fulfilled_story_id || "",
      })),
    };
  });

/** A caregiver asking one specific relative for a story, photograph or voice message. */
export const createStoryRequest = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      title: z.string().trim().min(1).max(140),
      note: z.string().trim().max(400).optional(),
      kind: z.enum(["story", "photograph", "voice_message"]),
      target_member_id: z.string().min(1).max(80),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "stories", "request");
    const db = base44.asServiceRole.entities;

    const target = await db.Member.get(data.target_member_id).catch(() => null);
    if (!target || target.care_space_id !== access.space.id || target.status !== "active") {
      throw fail(404, "That family member could not be found.");
    }

    const row = await db.StoryRequest.create({
      care_space_id: access.space.id,
      title: data.title,
      note: data.note || "",
      kind: data.kind,
      requested_by_member_id: access.member.id,
      requested_by_name: access.member.full_name || access.member.email || "",
      target_member_id: target.id,
      target_name: target.full_name || target.email || "A relative",
      status: "open",
    });

    await audit(base44, access, {
      action: "story_request.created",
      resource_type: "story_request",
      resource_id: row.id,
      summary: `Asked ${row.target_name} for ${row.kind === "story" ? "a story" : row.kind === "photograph" ? "a photograph" : "a voice message"}: ${row.title}`,
    });

    let delivery = { landed: false, reason: "" };
    if (target.user_id) {
      const sent = await notifyPerson(base44, {
        careSpaceId: access.space.id,
        timeZone: access.space.timezone || "UTC",
        userId: target.user_id,
        kind: "general",
        title: "A family member asked for your help",
        body: `${row.requested_by_name || "Someone"} would love ${row.kind === "story" ? "a story" : row.kind === "photograph" ? "a photograph" : "a voice message"} about "${row.title}".`,
        relatedId: row.id,
        url: "/contribute",
      });
      delivery.landed = (sent.sent || 0) > 0 || (sent.notice || 0) > 0;
      delivery.reason = sent.reason || "";
    } else {
      delivery.reason = "Not signed in yet.";
    }

    return { id: row.id, notified: delivery.landed, notify_reason: delivery.landed ? "" : delivery.reason };
  });

/** Only the person asked may decline it; fulfilling it happens by sharing the story (see createStory). */
export const declineStoryRequest = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1).max(80), note: z.string().trim().max(400).optional() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    const db = base44.asServiceRole.entities;

    const row = await db.StoryRequest.get(data.id).catch(() => null);
    if (!row || row.care_space_id !== access.space.id) throw fail(404, "That request could not be found.");
    if (row.target_member_id !== access.member.id) throw fail(403, "This was not asked of you.");
    if (row.status !== "open") throw fail(400, "This request has already been answered.");

    await db.StoryRequest.update(row.id, { status: "declined", decline_note: data.note || "" });
    await audit(base44, access, {
      action: "story_request.declined",
      resource_type: "story_request",
      resource_id: row.id,
      summary: `${access.member.full_name || access.member.email || "A relative"} could not help with "${row.title}"`,
    });

    let delivery = { landed: false, reason: "" };
    const requester = row.requested_by_member_id ? await db.Member.get(row.requested_by_member_id).catch(() => null) : null;
    if (requester?.user_id) {
      const sent = await notifyPerson(base44, {
        careSpaceId: access.space.id,
        timeZone: access.space.timezone || "UTC",
        userId: requester.user_id,
        kind: "general",
        title: "They could not help with that request",
        body: `${access.member.full_name || access.member.email || "A relative"} could not help with "${row.title}" this time.`,
        relatedId: row.id,
        url: "/caregiver/review",
      });
      delivery.landed = (sent.sent || 0) > 0 || (sent.notice || 0) > 0;
      delivery.reason = sent.reason || "";
    } else {
      delivery.reason = "Not signed in yet.";
    }

    return { ok: true, notified: delivery.landed, notify_reason: delivery.landed ? "" : delivery.reason };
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
      request_id: z.string().max(80).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "stories", "create");
    const db = base44.asServiceRole.entities;
    const assets = data.assets || [];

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

    // Caregivers hear about a new story; the copy carries no story text.
    const reviewers = await db.Member.filter({ care_space_id: access.space.id, status: "active" }, { limit: 50 });
    for (const member of reviewers.items || []) {
      if (member.role !== "owner" && member.role !== "caregiver") continue;
      if (!member.user_id || member.user_id === access.member.user_id) continue;
      await notifyPerson(base44, {
        careSpaceId: access.space.id,
        timeZone: access.space.timezone || "UTC",
        userId: member.user_id,
        kind: "story_review",
        title: "A family story to read",
        body: "Someone added a story. It is waiting for a caregiver to read it.",
        url: "/caregiver/review",
        relatedId: story.id,
      });
    }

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

    if (data.request_id) {
      const request = await db.StoryRequest.get(data.request_id).catch(() => null);
      if (request && request.care_space_id === access.space.id && request.target_member_id === access.member.id && request.status === "open") {
        await db.StoryRequest.update(request.id, { status: "fulfilled", fulfilled_story_id: story.id });
      }
    }

    return { id: story.id };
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
      });
      await audit(base44, access, {
        action: `story.${status}`,
        resource_type: "story",
        resource_id: story.id,
        summary: `${reviewer} ${status === "returned" ? "returned" : "declined"} “${story.title}”`,
      });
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
    });

    await audit(base44, access, {
      action: "story.approved",
      resource_type: "story",
      resource_id: story.id,
      summary: `${reviewer} published “${title}” to the memory library`,
    });

    return { ok: true, status: "approved", memory_id: memory.id };
  });
