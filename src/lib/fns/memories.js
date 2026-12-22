import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { audit, escapeRegex, fail, requireMember } from "@/lib/server/access.server";
import { overAiLimit, recordAiJob } from "@/lib/server/ai-job.server";
import { LANGUAGES, answerInLanguage, understandAnyLanguage } from "@/lib/languages";
import { sanitizePersonLinks, confirmedLinks } from "@/lib/person-links";
import { buildTimeline } from "@/lib/memory-date";

const assetSchema = z.object({
  file_uri: z.string().min(1).max(800),
  caption: z.string().max(200).optional(),
  kind: z.enum(["image", "audio"]).optional(),
});

const personLinkSchema = z.object({
  name: z.string().max(60).optional(),
  member_id: z.string().max(80).optional(),
  confirmed: z.boolean().optional(),
});

const memorySchema = z.object({
  title: z.string().min(1).max(160),
  body: z.string().max(6000).optional(),
  memory_date: z.string().max(40).optional(),
  era: z.string().max(40).optional(),
  place: z.string().max(120).optional(),
  people: z.array(z.string().max(60)).max(20).optional(),
  // Confirmed links to an existing Member record, for the names in `people`
  // that turn out to belong to someone with a seat here. Every relative named
  // in a memory still works with no link at all — this is additive, never
  // required.
  person_links: z.array(personLinkSchema).max(20).optional(),
  tags: z.array(z.string().max(40)).max(20).optional(),
  visibility: z.enum(["patient", "caregiver"]).optional(),
  assets: z.array(assetSchema).max(12).optional(),
});

async function assetsByMemory(db, careSpaceId, memoryIds) {
  if (!memoryIds.length) return new Map();
  const page = await db.MemoryAsset.filter(
    { care_space_id: careSpaceId, memory_id: { $in: memoryIds }, archived: { $ne: true } },
    { limit: 1000 },
  );
  const grouped = new Map();
  (page.items || []).forEach((asset) => {
    const list = grouped.get(asset.memory_id) || [];
    list.push(asset);
    grouped.set(asset.memory_id, list);
  });
  grouped.forEach((list) => list.sort((a, b) => (a.position || 0) - (b.position || 0)));
  return grouped;
}

export async function ensureTags(db, careSpaceId, labels) {
  const clean = [...new Set((labels || []).map((label) => label.trim()).filter(Boolean))];
  if (!clean.length) return;
  const existing = await db.Tag.filter({ care_space_id: careSpaceId }, { limit: 300 });
  const known = new Set((existing.items || []).map((tag) => tag.label.toLowerCase()));
  const missing = clean.filter((label) => !known.has(label.toLowerCase()));
  if (missing.length) {
    await db.Tag.bulkCreate(missing.map((label) => ({ care_space_id: careSpaceId, label })));
  }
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

    const [page, tags, total] = await Promise.all([
      db.Memory.filter(filter, { sort: "-created_date", limit: 60, ...(data?.cursor ? { cursor: data.cursor } : {}) }),
      db.Tag.filter({ care_space_id: access.space.id }, { limit: 300 }),
      db.Memory.count(filter),
    ]);
    const assets = await assetsByMemory(db, access.space.id, (page.items || []).map((memory) => memory.id));

    return {
      total,
      next_cursor: page.next_cursor || null,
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

    const assets = await db.MemoryAsset.filter(
      { memory_id: memory.id, archived: { $ne: true } },
      { sort: "position", limit: 40 },
    );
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
        person_links: memory.person_links || [],
        tags: memory.tags || [],
        ai_generated: !!memory.ai_generated,
        created_by_name: memory.created_by_name || "",
        created_date: memory.created_date,
      },
      assets: (assets.items || []).map((asset) => ({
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

    const memory = await db.Memory.create({
      care_space_id: access.space.id,
      title: data.title,
      body: data.body || "",
      memory_date: data.memory_date || "",
      era: data.era || "",
      place: data.place || "",
      visibility: data.visibility === "caregiver" ? "caregiver" : "patient",
      people: data.people || [],
      person_links: sanitizePersonLinks(data.person_links),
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
      person_links: z.array(personLinkSchema).max(20).optional(),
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
      // A form that does not know about links yet must never wipe ones a
      // caregiver already confirmed.
      person_links: data.person_links !== undefined ? sanitizePersonLinks(data.person_links) : memory.person_links || [],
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
    if (!memory || memory.care_space_id !== access.space.id) throw fail(404, "That memory could not be found.");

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
    if (asset.kind !== "audio") throw fail(400, "Only a recording can be transcribed.");

    // Spends the owner's credits. Permission to edit a memory is not
    // permission to transcribe the same recording in a loop.
    if (await overAiLimit(base44, access, context.user.id, "transcription")) {
      throw fail(429, "A good many recordings have been written down in the last hour. Please try again a little later.");
    }

    const transcript = await base44.asServiceRole.integrations.Core.TranscribeAudio({
      audio_url: asset.file_uri,
    });
    await recordAiJob(base44, access, {
      job_type: "transcription",
      status: "succeeded",
      input_summary: `Voice note on: ${asset.memory_id}`,
      output_summary: String(transcript || "").trim().slice(0, 300),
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

    await db.MemoryAsset.update(asset.id, { transcript: data.transcript });

    if (data.append_to_body) {
      const memory = await db.Memory.get(asset.memory_id).catch(() => null);
      if (memory && memory.care_space_id === access.space.id) {
        const body = [memory.body, data.transcript].filter(Boolean).join("\n\n").slice(0, 6000);
        await db.Memory.update(memory.id, { body });
      }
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
      language: z.enum(LANGUAGES).default("en"),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "view");
    if (!access.can("memories", "create") && !access.can("memories", "edit")) {
      throw fail(403, "You cannot add memories to this care space.");
    }

    // Spends the owner's AI credits, and nothing bounded how often.
    if (await overAiLimit(base44, access, context.user.id, "elaboration")) {
      throw fail(429, "A few drafts have been written in the last hour. Please try again a little later.");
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

    const draft = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: [
        "You help a family member write down a memory about someone living with dementia.",
        "Use ONLY the details below. Never invent names, dates, places or events.",
        understandAnyLanguage(),
        answerInLanguage(data.language),
        "If a detail is missing, write around it rather than guessing.",
        "Write three to five short, warm sentences in plain language, in the third person, the way a family member would tell the story.",
        "Return only those sentences: no heading, no quotation marks, no explanation.",
        "",
        details,
      ].join("\n"),
    });

    // Both the family's record of what credits bought, and the thing the
    // hourly limit above counts.
    await recordAiJob(base44, access, {
      job_type: "elaboration",
      status: "succeeded",
      input_summary: `Draft for: ${data.title}`,
      output_summary: `${String(draft || "").trim().length} characters drafted`,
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

    // The same rule listMemories has always applied: a caregiver-only memory
    // is not part of the patient's world at all. Without it, "you may have
    // written this already" handed a patient the title and a 140-character
    // excerpt of a memory written to be kept from them.
    const similarFilter = { care_space_id: access.space.id, archived: { $ne: true } };
    if (access.role === "patient") similarFilter.visibility = { $ne: "caregiver" };

    const page = await db.Memory.filter(similarFilter, { sort: "-created_date", limit: 200 });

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
  if (!asset || asset.care_space_id !== access.space.id) throw fail(404, "That recording could not be found.");
  if (asset.kind !== "audio") throw fail(400, "Only a recording can be written down.");
  const memory = await db.Memory.get(asset.memory_id).catch(() => null);
  if (!memory || memory.care_space_id !== access.space.id) throw fail(404, "That memory could not be found.");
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

    // Same cap as the caregiver path above, for the same reason.
    if (await overAiLimit(base44, access, context.user.id, "transcription")) {
      throw fail(429, "A good many recordings have been written down in the last hour. Please try again a little later.");
    }

    const transcript = await base44.asServiceRole.integrations.Core.TranscribeAudio({
      audio_url: asset.file_uri,
    });
    await recordAiJob(base44, access, {
      job_type: "transcription",
      status: "succeeded",
      input_summary: `Own recording on: ${asset.memory_id}`,
      output_summary: String(transcript || "").trim().slice(0, 300),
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

/**
 * Confirms, or withdraws confirmation of, a memory's link from a named
 * reference to an existing Member record. Review, not authorship: this never
 * creates a link on its own and never requires every person a memory names to
 * hold an account — it only lets a caregiver say "yes, that is who this is"
 * about a link someone (a caregiver, or a future suggestion) already proposed.
 */
export const confirmPersonLink = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      memory_id: z.string().min(1).max(80),
      member_id: z.string().min(1).max(80),
      name: z.string().max(60).optional(),
      confirmed: z.boolean(),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "edit");
    const db = base44.asServiceRole.entities;

    const memory = await db.Memory.get(data.memory_id).catch(() => null);
    if (!memory || memory.care_space_id !== access.space.id) throw fail(404, "That memory could not be found.");

    // The member being linked must be a real seat in this same care space —
    // never a client-supplied id from another family's space.
    const member = await db.Member.get(data.member_id).catch(() => null);
    if (!member || member.care_space_id !== access.space.id) throw fail(404, "That person could not be found.");

    const existing = memory.person_links || [];
    const withoutThis = existing.filter((link) => link.member_id !== data.member_id);
    const nextLinks = sanitizePersonLinks([
      ...withoutThis,
      { name: data.name || existing.find((link) => link.member_id === data.member_id)?.name || member.full_name || "", member_id: data.member_id, confirmed: data.confirmed },
    ]);

    await db.Memory.update(memory.id, { person_links: nextLinks });
    await audit(base44, access, {
      action: data.confirmed ? "memory.person_confirmed" : "memory.person_unconfirmed",
      resource_type: "memory",
      resource_id: memory.id,
      summary: data.confirmed ? `A person link was confirmed on: ${memory.title}` : `A person link was withdrawn on: ${memory.title}`,
    });

    return { person_links: nextLinks };
  });

/**
 * Other memories related to this one by confirmed people, by place, by tag,
 * or by the same recorded date — in that order of relevance. Only *confirmed*
 * person links count: an unconfirmed guess at who someone is must never widen
 * what gets surfaced as related.
 */
export const getRelatedMemories = createServerFn({ method: "POST" })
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

    const confirmedMemberIds = new Set(confirmedLinks(memory.person_links).map((link) => link.member_id));
    const tags = new Set(memory.tags || []);

    const filter = { care_space_id: access.space.id, archived: { $ne: true }, id: { $ne: memory.id } };
    if (access.role === "patient") filter.visibility = { $ne: "caregiver" };
    const page = await db.Memory.filter(filter, { sort: "-created_date", limit: 300 });

    const scored = (page.items || []).map((row) => {
      let score = 0;
      const rowConfirmed = confirmedLinks(row.person_links).map((link) => link.member_id);
      if (rowConfirmed.some((id) => confirmedMemberIds.has(id))) score += 6;
      if (memory.place && row.place && memory.place.toLowerCase() === row.place.toLowerCase()) score += 3;
      if (memory.memory_date && row.memory_date && memory.memory_date === row.memory_date) score += 3;
      const sharedTags = (row.tags || []).filter((tag) => tags.has(tag));
      score += sharedTags.length;
      return { row, score };
    });

    const related = scored
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
      .map((item) => ({
        id: item.row.id,
        title: item.row.title,
        place: item.row.place || "",
        memory_date: item.row.memory_date || "",
        score: item.score,
      }));

    return { items: related };
  });

/**
 * A timeline of this care space's memories, grouped by year, built only from
 * dates a family actually recorded. A memory whose date is unknown stays
 * unknown rather than being inferred a place in the order — see
 * `src/lib/memory-date.js`.
 */
export const getMemoryTimeline = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "view");
    const db = base44.asServiceRole.entities;

    const filter = { care_space_id: access.space.id, archived: { $ne: true } };
    if (access.role === "patient") filter.visibility = { $ne: "caregiver" };
    const page = await db.Memory.filter(filter, { limit: 1000 });

    const { years, undated } = buildTimeline(page.items || []);
    return {
      years: years.map((group) => ({
        year: group.year,
        items: group.items.map((memory) => ({
          id: memory.id,
          title: memory.title,
          place: memory.place || "",
          memory_date: memory.memory_date || "",
          timeline_kind: memory.timeline_kind,
        })),
      })),
      undated_count: undated.length,
    };
  });
