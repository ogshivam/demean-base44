import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { audit, escapeRegex, fail, requireMember } from "@/lib/server/access.server";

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
  assets: z.array(assetSchema).max(12).optional(),
});

async function assetsByMemory(db, careSpaceId) {
  const page = await db.MemoryAsset.filter({ care_space_id: careSpaceId }, { limit: 600 });
  const grouped = new Map();
  (page.items || []).forEach((asset) => {
    const list = grouped.get(asset.memory_id) || [];
    list.push(asset);
    grouped.set(asset.memory_id, list);
  });
  grouped.forEach((list) => list.sort((a, b) => (a.position || 0) - (b.position || 0)));
  return grouped;
}

async function ensureTags(db, careSpaceId, labels) {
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
      })
      .optional(),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "view");
    const db = base44.asServiceRole.entities;

    const filter = { care_space_id: access.space.id };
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

    const [page, assets, tags, total] = await Promise.all([
      db.Memory.filter(filter, { sort: "-created_date", limit: 60 }),
      assetsByMemory(db, access.space.id),
      db.Tag.filter({ care_space_id: access.space.id }, { limit: 300 }),
      db.Memory.count({ care_space_id: access.space.id }),
    ]);

    return {
      total,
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

    const assets = await db.MemoryAsset.filter({ memory_id: memory.id }, { sort: "position", limit: 40 });
    return {
      can_edit: access.can("memories", "edit"),
      can_delete: access.can("memories", "delete"),
      memory: {
        id: memory.id,
        title: memory.title,
        body: memory.body || "",
        memory_date: memory.memory_date || "",
        era: memory.era || "",
        place: memory.place || "",
        people: memory.people || [],
        tags: memory.tags || [],
        ai_generated: !!memory.ai_generated,
        created_by_name: memory.created_by_name || "",
        created_date: memory.created_date,
      },
      assets: (assets.items || []).map((asset) => ({
        id: asset.id,
        caption: asset.caption || "",
        kind: asset.kind || "image",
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
      people: data.people || [],
      tags: data.tags || [],
      cover_file_uri: assets[0]?.file_uri || "",
      ai_generated: false,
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
      if (owned.length) await db.MemoryAsset.deleteMany({ id: { $in: owned.map((asset) => asset.id) } });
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

export const deleteMemory = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ memory_id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "delete");
    const db = base44.asServiceRole.entities;
    const memory = await db.Memory.get(data.memory_id).catch(() => null);
    if (!memory || memory.care_space_id !== access.space.id) throw fail(404, "That memory could not be found.");

    await db.MemoryAsset.deleteMany({ memory_id: memory.id });
    await db.Memory.delete(memory.id);
    await audit(base44, access, {
      action: "memory.deleted",
      resource_type: "memory",
      resource_id: memory.id,
      summary: `Memory removed: ${memory.title}`,
    });
    return { ok: true };
  });