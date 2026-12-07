import { entityPages } from "@/lib/entity-pages";
import { ensureTags } from "@/lib/server/tags.server";
import { createServerFn } from "@tanstack/react-start";
import { requireOwnedUploads } from "@/lib/server/private-upload.server";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { audit, escapeRegex, fail, requireMember } from "@/lib/server/access.server";
import { reserveAiAttempt } from "@/lib/server/ai-quota.server";
import { snapshotMemoryAssets, restoreMemoryAssets } from "@/lib/server/memory-revision-media.server";

const assetSchema = z.object({
  file_uri: z.string().min(1).max(800),
  caption: z.string().max(200).optional(),
  kind: z.enum(["image", "audio"]).optional(),
});

const memorySchema = z.object({
  title: z.string().min(1).max(160),
  body: z.string().max(6000).optional(),
  memory_date: z.string().max(40).optional(),
  era: z.string().max(40).optional(),
  place: z.string().max(120).optional(),
  people: z.array(z.string().max(60)).max(20).optional(),
  tags: z.array(z.string().max(40)).max(20).optional(),
  visibility: z.enum(["patient", "caregiver"]).optional(),
  assets: z.array(assetSchema).max(12).optional(),
});

const REVISION_FIELDS = ["title", "body", "memory_date", "era", "place", "visibility", "people", "tags"];
const revisionSnapshot = (memory) => Object.fromEntries(REVISION_FIELDS.map((key) => [key, memory[key] ?? (key === "people" || key === "tags" ? [] : key === "visibility" ? "patient" : "")]));
async function saveMemoryRevision(db, access, user, memory) {
  const assetIds = await snapshotMemoryAssets(db.MemoryAsset, access.space.id, memory.id);
  await db.MemoryRevision.create({ care_space_id: access.space.id, memory_id: memory.id, actor_user_id: user.id, saved_at: new Date().toISOString(), snapshot: revisionSnapshot(memory), asset_ids: assetIds });
  return assetIds;
}

async function assetsByMemory(db, careSpaceId, memoryIds) {
  if (!memoryIds.length) return new Map();
  const grouped = new Map();
  for await (const asset of entityPages(db.MemoryAsset, { care_space_id: careSpaceId, memory_id: { $in: memoryIds }, archived: { $ne: true } }, 600)) {
    const list = grouped.get(asset.memory_id) || [];
    list.push(asset);
    grouped.set(asset.memory_id, list);
  }
  grouped.forEach((list) => list.sort((a, b) => (a.position || 0) - (b.position || 0)));
  return grouped;
}


export const listMemories = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z
      .object({
        query: z.string().max(120).optional(),
        tag: z.string().max(60).optional(),
        cursor: z.string().max(1000).optional(),
      })
      .optional(),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "view");
    const db = base44.asServiceRole.entities;

    const filter = { care_space_id: access.space.id, archived: { $ne: true } };
    // A caregiver-only memory is not part of the patient's world at all.
    if (access.role === "patient") filter.visibility = { $ne: "caregiver" };
    if (data?.tag) filter.tags = data.tag;
    const query = (data?.query || "").trim();
    if (query) {
      const pattern = escapeRegex(query);
      filter.$or = [
        { title: { $regex: pattern, $options: "i" } },
        { body: { $regex: pattern, $options: "i" } },
        { place: { $regex: pattern, $options: "i" } },
        { people: { $regex: pattern, $options: "i" } },
        { tags: { $regex: pattern, $options: "i" } },
      ];
    }

    const page = await db.Memory.filter(filter, { sort: "-created_date", limit: 60, ...(data?.cursor ? { cursor: data.cursor } : {}) });
    if (page.has_more && !page.next_cursor) throw new Error("Memory pagination could not continue.");
    const [assets, tags, total] = await Promise.all([
      assetsByMemory(db, access.space.id, (page.items || []).map((memory) => memory.id)),
      db.Tag.filter({ care_space_id: access.space.id }, { limit: 300 }),
      db.Memory.count(filter),
    ]);

    return {
      total,
      next_cursor: page.has_more ? page.next_cursor : null,
      can_create: access.can("memories", "create"),
      tags: (tags.items || []).map((tag) => tag.label).sort((a, b) => a.localeCompare(b)),
      items: (page.items || []).map((memory) => {
        const photos = (assets.get(memory.id) || []).filter((asset) => asset.kind !== "audio");
        return {
          id: memory.id,
          title: memory.title,
          excerpt: (memory.body || "").slice(0, 160),
          memory_date: memory.memory_date || "",
          era: memory.era || "",
          place: memory.place || "",
          visibility: memory.visibility || "patient",
          people: memory.people || [],
          tags: memory.tags || [],
          cover_asset_id: photos[0]?.id || null,
          asset_count: photos.length,
          ai_generated: !!memory.ai_generated,
          created_by_name: memory.created_by_name || "",
          created_date: memory.created_date,
        };
      }),
    };
  });

export const getMemory = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ memory_id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "view");
    const db = base44.asServiceRole.entities;
    const memory = await db.Memory.get(data.memory_id).catch(() => null);
    if (!memory || memory.care_space_id !== access.space.id) throw fail(404, "That memory could not be found.");
    if (access.role === "patient" && memory.visibility === "caregiver") {
      throw fail(404, "That memory could not be found.");
    }

    const assets = [];
    for await (const asset of entityPages(db.MemoryAsset, { care_space_id: access.space.id, memory_id: memory.id, archived: { $ne: true } }, 200)) assets.push(asset);
    assets.sort((a, b) => (a.position || 0) - (b.position || 0));
    return {
      can_edit: access.can("memories", "edit"),
      can_delete: access.can("memories", "delete"),
      // The person who made a memory may always have their own recording
      // written down, without gaining the right to change anyone else's.
      can_transcribe: access.can("memories", "edit") || memory.created_by_id === context.user.id,
      memory: {
        id: memory.id,
        title: memory.title,
        body: memory.body || "",
        memory_date: memory.memory_date || "",
        era: memory.era || "",
        place: memory.place || "",
        visibility: memory.visibility || "patient",
        people: memory.people || [],
        tags: memory.tags || [],
        ai_generated: !!memory.ai_generated,
        created_by_name: memory.created_by_name || "",
        created_date: memory.created_date,
      },
      assets: assets.map((asset) => ({
        id: asset.id,
        caption: asset.caption || "",
        kind: asset.kind || "image",
        duration_seconds: asset.duration_seconds || 0,
        transcript: asset.transcript || "",
      })),
    };
  });

export const createMemory = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(memorySchema)
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "create");
    const db = base44.asServiceRole.entities;
    const assets = (data.assets || []).filter((asset) => asset.file_uri);
    await requireOwnedUploads(db, access, context.user, "memory", assets.map((asset) => asset.file_uri));

    const memory = await db.Memory.create({
      care_space_id: access.space.id,
      title: data.title,
      body: data.body || "",
      memory_date: data.memory_date || "",
      era: data.era || "",
      place: data.place || "",
      visibility: data.visibility === "caregiver" ? "caregiver" : "patient",
      people: data.people || [],
      tags: data.tags || [],
      cover_file_uri: assets[0]?.file_uri || "",
      ai_generated: false,
      created_by_id: context.user.id,
      created_by_name: access.member.full_name || access.member.email || "",
    });

    if (assets.length) {
      await db.MemoryAsset.bulkCreate(
        assets.map((asset, index) => ({
          care_space_id: access.space.id,
          memory_id: memory.id,
          file_uri: asset.file_uri,
          kind: asset.kind || "image",
          caption: asset.caption || "",
          position: index,
        })),
      );
    }

    await ensureTags(db, access.space.id, data.tags);
    await audit(base44, access, {
      action: "memory.created",
      resource_type: "memory",
      resource_id: memory.id,
      summary: `Memory added: ${data.title}`,
    });
    return { id: memory.id };
  });

export const updateMemory = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      memory_id: z.string().min(1).max(80),
      title: z.string().min(1).max(160),
      body: z.string().max(6000).optional(),
      memory_date: z.string().max(40).optional(),
      era: z.string().max(40).optional(),
      place: z.string().max(120).optional(),
      people: z.array(z.string().max(60)).max(20).optional(),
      tags: z.array(z.string().max(40)).max(20).optional(),
      visibility: z.enum(["patient", "caregiver"]).optional(),
      assets: z.array(assetSchema).max(12).optional(),
      removed_asset_ids: z.array(z.string().max(80)).max(20).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "edit");
    const db = base44.asServiceRole.entities;
    const memory = await db.Memory.get(data.memory_id).catch(() => null);
    if (!memory || memory.care_space_id !== access.space.id) throw fail(404, "That memory could not be found.");
    await requireOwnedUploads(db, access, context.user, "memory", (data.assets || []).map((asset) => asset.file_uri));

    // Preserve the exact prior text before making any changes. Revision data is
    // service-role only and is exposed through the same memory permissions.
    await saveMemoryRevision(db, access, context.user, memory);

    const removed = data.removed_asset_ids || [];
    if (removed.length) {
      const owned = await db.MemoryAsset.filter({ memory_id: memory.id, id: { $in: removed } });
      if (owned.length) {
        await db.MemoryAsset.bulkUpdate(
          owned.map((asset) => ({
            id: asset.id,
            archived: true,
            archived_at: new Date().toISOString(),
            archived_by_name: access.member.full_name || access.member.email || "",
            archive_reason: "Removed from the memory",
          })),
        );
      }
    }

    const existing = await db.MemoryAsset.filter({ memory_id: memory.id }, { sort: "position", limit: 40 });
    let position = (existing.items || []).length;
    const additions = (data.assets || []).filter((asset) => asset.file_uri);
    if (additions.length) {
      await db.MemoryAsset.bulkCreate(
        additions.map((asset) => ({
          care_space_id: access.space.id,
          memory_id: memory.id,
          file_uri: asset.file_uri,
          kind: asset.kind || "image",
          caption: asset.caption || "",
          position: position++,
        })),
      );
    }

    await db.Memory.update(memory.id, {
      title: data.title,
      body: data.body || "",
      memory_date: data.memory_date || "",
      era: data.era || "",
      place: data.place || "",
      visibility: data.visibility === "caregiver" ? "caregiver" : "patient",
      people: data.people || [],
      tags: data.tags || [],
    });

    await ensureTags(db, access.space.id, data.tags);
    await audit(base44, access, {
      action: "memory.updated",
      resource_type: "memory",
      resource_id: memory.id,
      summary: `Memory edited: ${data.title}`,
    });
    return { ok: true };
  });

export const listMemoryRevisions = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ memory_id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "edit");
    const db = base44.asServiceRole.entities;
    const memory = await db.Memory.get(data.memory_id).catch(() => null);
    if (!memory || memory.archived || memory.care_space_id !== access.space.id) throw fail(404, "That memory could not be found.");
    const page = await db.MemoryRevision.filter({ care_space_id: access.space.id, memory_id: memory.id }, { sort: "-saved_at", limit: 20 });
    return { items: (page.items || []).map((row) => ({ id: row.id, saved_at: row.saved_at, title: row.snapshot?.title || "", has_media_history: Array.isArray(row.asset_ids) })) };
  });

export const restoreMemoryRevision = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ memory_id: z.string().min(1).max(80), revision_id: z.string().min(1).max(80), restore_media: z.boolean().optional() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "edit");
    const db = base44.asServiceRole.entities;
    const memory = await db.Memory.get(data.memory_id).catch(() => null);
    const revision = await db.MemoryRevision.get(data.revision_id).catch(() => null);
    if (!memory || memory.archived || memory.care_space_id !== access.space.id || !revision || revision.care_space_id !== access.space.id || revision.memory_id !== memory.id) throw fail(404, "That version could not be found.");
    if (data.restore_media && !Array.isArray(revision.asset_ids)) throw fail(400, "This version has no media history available.");
    const assetIds = await saveMemoryRevision(db, access, context.user, memory);
    try {
      if (data.restore_media) await restoreMemoryAssets(db.MemoryAsset, access.space.id, memory.id, revision.asset_ids, access.member.full_name || access.member.email || "");
      await db.Memory.update(memory.id, revisionSnapshot(revision.snapshot || {}));
    } catch (error) {
      if (data.restore_media) await restoreMemoryAssets(db.MemoryAsset, access.space.id, memory.id, assetIds).catch(() => {});
      throw error;
    }
    await ensureTags(db, access.space.id, revision.snapshot?.tags || []);
    await audit(base44, access, { action: "memory.revision_restored", resource_type: "memory", resource_id: memory.id, summary: "An earlier memory version was restored" });
    return { ok: true };
  });

export const deleteMemory = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ memory_id: z.string().min(1).max(80), reason: z.string().max(200).optional() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "delete");
    const db = base44.asServiceRole.entities;
    const memory = await db.Memory.get(data.memory_id).catch(() => null);
    if (!memory || memory.care_space_id !== access.space.id) throw fail(404, "That memory could not be found.");

    // Archiving is the only removal path. The memory, its media and its history
    // all survive, and an owner can put it back.
    const stamp = {
      archived: true,
      archived_at: new Date().toISOString(),
      archived_by_name: access.member.full_name || access.member.email || "",
      archive_reason: data.reason || "",
    };
    // Only assets that are still active are carried down with the parent, and
    // they are marked so restore brings back exactly these — never one that was
    // removed on its own earlier.
    const assets = await db.MemoryAsset.filter(
      { memory_id: memory.id, archived: { $ne: true } },
      { limit: 100 },
    );
    if ((assets.items || []).length) {
      await db.MemoryAsset.bulkUpdate(
        (assets.items || []).map((asset) => ({ id: asset.id, ...stamp, archived_with_parent: true })),
      );
    }
    await db.Memory.update(memory.id, stamp);
    await audit(base44, access, {
      action: "memory.archived",
      resource_type: "memory",
      resource_id: memory.id,
      summary: `Memory archived: ${memory.title}`,
    });
    return { ok: true };
  });

async function ownedAsset(base44, access, assetId) {
  const asset = await base44.asServiceRole.entities.MemoryAsset.get(assetId).catch(() => null);
  if (!asset || asset.care_space_id !== access.space.id) throw fail(404, "That recording could not be found.");
  return asset;
}

export const addVoiceNote = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      memory_id: z.string().min(1).max(80),
      file_uri: z.string().min(1).max(800),
      caption: z.string().max(200).optional(),
      duration_seconds: z.number().min(0).max(600).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "edit");
    const db = base44.asServiceRole.entities;
    const memory = await db.Memory.get(data.memory_id).catch(() => null);
    if (!memory || memory.archived || memory.care_space_id !== access.space.id) throw fail(404, "That memory could not be found.");
    await requireOwnedUploads(db, access, context.user, "memory", [data.file_uri]);
    await saveMemoryRevision(db, access, context.user, memory);

    const existing = await db.MemoryAsset.filter({ memory_id: memory.id }, { limit: 60 });
    const asset = await db.MemoryAsset.create({
      care_space_id: access.space.id,
      memory_id: memory.id,
      file_uri: data.file_uri,
      kind: "audio",
      caption: data.caption || "",
      duration_seconds: Math.round(data.duration_seconds || 0),
      transcript: "",
      position: (existing.items || []).length,
    });

    await audit(base44, access, {
      action: "memory.voice_added",
      resource_type: "memory",
      resource_id: memory.id,
      summary: `Voice note added to: ${memory.title}`,
    });
    return { id: asset.id };
  });

/**
 * Returns the text only. Nothing is written: the caregiver reads, edits and
 * then decides whether to keep it.
 */
export const transcribeVoiceNote = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ asset_id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "edit");
    const asset = await ownedAsset(base44, access, data.asset_id);
    const memory = await base44.asServiceRole.entities.Memory.get(asset.memory_id).catch(() => null);
    if (asset.archived || !memory || memory.archived || memory.care_space_id !== access.space.id) throw fail(404, "That recording could not be found.");
    if (asset.kind !== "audio") throw fail(400, "Only a recording can be transcribed.");

    await reserveAiAttempt(base44, access, context.user, "recording transcription");
    const transcript = await base44.asServiceRole.integrations.Core.TranscribeAudio({
      audio_url: asset.file_uri,
    });
    await audit(base44, access, {
      action: "memory.transcribed",
      resource_type: "memory_asset",
      resource_id: asset.id,
      summary: "A recording was transcribed for review",
    });
    return { transcript: String(transcript || "").trim().slice(0, 6000) };
  });

export const saveTranscript = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      asset_id: z.string().min(1).max(80),
      transcript: z.string().min(1).max(6000),
      append_to_body: z.boolean().optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "edit");
    const db = base44.asServiceRole.entities;
    const asset = await ownedAsset(base44, access, data.asset_id);
    if (asset.kind !== "audio" || asset.archived) throw fail(404, "That recording could not be found.");
    const memory = await db.Memory.get(asset.memory_id).catch(() => null);
    if (!memory || memory.archived || memory.care_space_id !== access.space.id) throw fail(404, "That memory could not be found.");
    if (data.append_to_body) await saveMemoryRevision(db, access, context.user, memory);

    await db.MemoryAsset.update(asset.id, { transcript: data.transcript });

    if (data.append_to_body) {
      const body = [memory.body, data.transcript].filter(Boolean).join("\n\n").slice(0, 6000);
      await db.Memory.update(memory.id, { body });
    }

    await audit(base44, access, {
      action: "memory.transcript_kept",
      resource_type: "memory_asset",
      resource_id: asset.id,
      summary: data.append_to_body ? "A transcript was added to a memory" : "A transcript was kept",
    });
    return { ok: true };
  });

export const deleteVoiceNote = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ asset_id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "edit");
    const asset = await ownedAsset(base44, access, data.asset_id);
    if (asset.kind !== "audio") throw fail(400, "Only a recording can be removed here.");
    if (asset.archived) return { ok: true };
    const db = base44.asServiceRole.entities;
    const memory = await db.Memory.get(asset.memory_id).catch(() => null);
    if (!memory || memory.archived || memory.care_space_id !== access.space.id) throw fail(404, "That memory could not be found.");
    await saveMemoryRevision(db, access, context.user, memory);
    await base44.asServiceRole.entities.MemoryAsset.update(asset.id, {
      archived: true,
      archived_at: new Date().toISOString(),
      archived_by_name: access.member.full_name || access.member.email || "",
      archive_reason: "Voice note removed",
    });
    await audit(base44, access, {
      action: "memory.voice_archived",
      resource_type: "memory",
      resource_id: asset.memory_id,
      summary: "A voice note was removed",
    });
    return { ok: true };
  });

/**
 * A writing aid, not an author. It may only rephrase the details the caregiver
 * typed, and the result is returned for them to read, edit and accept.
 */
export const draftMemoryText = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      title: z.string().min(1).max(160),
      notes: z.string().max(2000).optional(),
      place: z.string().max(120).optional(),
      era: z.string().max(40).optional(),
      memory_date: z.string().max(40).optional(),
      people: z.array(z.string().max(60)).max(20).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "view");
    if (!access.can("memories", "create") && !access.can("memories", "edit")) {
      throw fail(403, "You cannot add memories to this care space.");
    }

    const details = [
      `Title: ${data.title}`,
      data.memory_date ? `When: ${data.memory_date}` : "",
      data.era ? `Era: ${data.era}` : "",
      data.place ? `Where: ${data.place}` : "",
      data.people?.length ? `People: ${data.people.join(", ")}` : "",
      data.notes ? `What the family has written so far: ${data.notes}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    await reserveAiAttempt(base44, access, context.user, "memory draft");
    const draft = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: [
        "You help a family member write down a memory about someone living with dementia.",
        "Use ONLY the details below. Never invent names, dates, places or events.",
        "If a detail is missing, write around it rather than guessing.",
        "Write three to five short, warm sentences in plain language, in the third person, the way a family member would tell the story.",
        "Return only those sentences: no heading, no quotation marks, no explanation.",
        "",
        details,
      ].join("\n"),
    });

    await audit(base44, access, {
      action: "memory.draft_requested",
      resource_type: "memory",
      resource_id: "",
      summary: `A writing draft was requested for: ${data.title}`,
    });

    return { draft: String(draft || "").trim().slice(0, 2000) };
  });

const STOPWORDS = new Set([
  "the", "and", "for", "with", "that", "this", "was", "were", "his", "her", "hers", "our", "ours",
  "their", "them", "they", "she", "him", "you", "your", "from", "into", "about", "when", "then",
  "than", "there", "here", "have", "had", "has", "not", "but", "all", "one", "two", "day", "did",
  "does", "doing", "been", "being", "would", "could", "should", "very", "just", "also", "still",
]);

function words(text) {
  return new Set(
    String(text || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((word) => word.length > 2 && !STOPWORDS.has(word)),
  );
}

/** How much of the shorter set the two share — symmetric and cheap. */
function overlap(left, right) {
  if (!left.size || !right.size) return 0;
  let shared = 0;
  left.forEach((word) => {
    if (right.has(word)) shared += 1;
  });
  return shared / Math.min(left.size, right.size);
}

/**
 * Looks for memories that already say something similar before a new one is
 * written. This reads the care space's own text and compares words — it makes
 * no AI call and writes nothing. The result is a question for the person, never
 * a block, and nothing is ever merged or removed automatically.
 */
export const findSimilarMemories = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      title: z.string().min(1).max(160),
      body: z.string().max(2000).optional(),
      exclude_id: z.string().max(80).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "view");
    const db = base44.asServiceRole.entities;

    const mine = words(`${data.title} ${data.body || ""}`);
    const myTitle = words(data.title);
    if (!mine.size) return { items: [] };

    const page = await db.Memory.filter(
      { care_space_id: access.space.id, archived: { $ne: true }, ...(access.role === "patient" ? { visibility: { $ne: "caregiver" } } : {}) },
      { sort: "-created_date", limit: 200 },
    );

    const items = (page.items || [])
      .filter((memory) => memory.id !== data.exclude_id)
      .map((memory) => {
        const theirs = words(
          [
            memory.title,
            memory.body,
            memory.place,
            (memory.people || []).join(" "),
            (memory.tags || []).join(" "),
          ].join(" "),
        );
        const score = Math.min(1, overlap(mine, theirs) * 0.7 + overlap(myTitle, words(memory.title)) * 0.3);
        return {
          id: memory.id,
          title: memory.title,
          excerpt: (memory.body || "").slice(0, 140),
          memory_date: memory.memory_date || "",
          score: Math.round(score * 100),
        };
      })
      .filter((memory) => memory.score >= 42)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    return { items };
  });

/**
 * A recording may be written down by someone allowed to edit memories, and by
 * the person who made the memory it belongs to. The audio is never altered, and
 * the words are stored only after they have been read and kept.
 */
async function writableRecording(base44, access, user, assetId) {
  const db = base44.asServiceRole.entities;
  const asset = await db.MemoryAsset.get(assetId).catch(() => null);
  if (!asset || asset.archived || asset.care_space_id !== access.space.id) throw fail(404, "That recording could not be found.");
  if (asset.kind !== "audio") throw fail(400, "Only a recording can be written down.");
  const memory = await db.Memory.get(asset.memory_id).catch(() => null);
  if (!memory || memory.archived || memory.care_space_id !== access.space.id || (access.role === "patient" && memory.visibility === "caregiver")) throw fail(404, "That memory could not be found.");
  const mayWrite = access.can("memories", "edit") || memory.created_by_id === user.id;
  if (!mayWrite) throw fail(403, "You can only write down your own recordings.");
  return { asset, memory };
}

/** Returns the words only. Nothing is stored until the person keeps them. */
export const transcribeOwnRecording = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ asset_id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "view");
    const { asset } = await writableRecording(base44, access, context.user, data.asset_id);

    await reserveAiAttempt(base44, access, context.user, "own recording transcription");
    const transcript = await base44.asServiceRole.integrations.Core.TranscribeAudio({
      audio_url: asset.file_uri,
    });
    await audit(base44, access, {
      action: "memory.transcribed",
      resource_type: "memory_asset",
      resource_id: asset.id,
      summary: "A recording was written down for review",
    });
    return { transcript: String(transcript || "").trim().slice(0, 6000) };
  });

export const saveOwnTranscript = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      asset_id: z.string().min(1).max(80),
      transcript: z.string().min(1).max(6000),
      append_to_body: z.boolean().optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "view");
    const { asset, memory } = await writableRecording(base44, access, context.user, data.asset_id);
    const db = base44.asServiceRole.entities;

    if (data.append_to_body && !String(memory.body || "").trim()) {
      await saveMemoryRevision(db, access, context.user, memory);
    }

    await db.MemoryAsset.update(asset.id, { transcript: data.transcript });

    // Only a memory with no story yet takes these words as its story, so nothing
    // already written is ever overwritten or repeated.
    if (data.append_to_body && !String(memory.body || "").trim()) {
      await db.Memory.update(memory.id, { body: data.transcript });
    }

    await audit(base44, access, {
      action: "memory.transcript_saved",
      resource_type: "memory_asset",
      resource_id: asset.id,
      summary: "Words were kept for a recording",
    });
    return { ok: true };
  });
