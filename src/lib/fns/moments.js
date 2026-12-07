import { entityPages } from "@/lib/entity-pages";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { audit, fail, requireMember, zonedNow } from "@/lib/server/access.server";

const MAX_MOMENTS = 12;

/** Does this memory's month and day fall on today? Year is deliberately ignored. */
function onThisDay(memoryDate, today) {
  const parts = String(memoryDate || "").slice(0, 10).split("-");
  const now = String(today || "").split("-");
  if (parts.length !== 3 || now.length !== 3) return false;
  return parts[1] === now[1] && parts[2] === now[2];
}

/**
 * The patient's Moments: a small, ordered set of their own memories, each with
 * one photograph. Pinned memories come first, then anything that happened on
 * this date, then the rest newest-first. Caregiver-only memories never appear,
 * and neither does anything a caregiver has kept out.
 */
export const getMoments = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "view");
    const db = base44.asServiceRole.entities;
    const today = zonedNow(access.space.timezone || "UTC").date;

    const memories = [];
    for await (const memory of entityPages(db.Memory, {
      care_space_id: access.space.id, archived: { $ne: true },
      visibility: { $ne: "caregiver" }, moment_excluded: { $ne: true },
    })) memories.push(memory);
    const profilePage = await db.PatientProfile.filter({ care_space_id: access.space.id }, { limit: 1 });
    const profile = profilePage.items?.[0] || {};
    // Rotate within each priority group, so a long library does not always
    // show the same memories. Stable IDs keep ordering independent of storage.
    let dayNumber = 0;
    for (const character of today) dayNumber = (dayNumber * 31 + character.charCodeAt(0)) >>> 0;
    const groups = [[], [], []];
    for (const memory of memories) groups[memory.moment_pinned ? 0 : onThisDay(memory.memory_date, today) ? 1 : 2].push(memory);
    const rotatingGroups = groups.map((group) => {
      group.sort((a, b) => String(a.id).localeCompare(String(b.id)));
      if (!group.length) return [];
      const offset = dayNumber % group.length;
      return [...group.slice(offset), ...group.slice(0, offset)];
    });
    const selected = [];
    while (selected.length < MAX_MOMENTS && rotatingGroups.some((group) => group.length)) {
      for (const group of rotatingGroups) {
        if (group.length && selected.length < MAX_MOMENTS) selected.push(group.shift());
      }
    }
    const ids = selected.map((memory) => memory.id);
    const assetPage = ids.length
      ? await db.MemoryAsset.filter({ care_space_id: access.space.id, memory_id: { $in: ids }, kind: "image", archived: { $ne: true } }, { limit: 400 })
      : { items: [] };
    const cover = new Map();
    for (const asset of assetPage.items || []) {
      if (!asset.file_uri) continue;
      const held = cover.get(asset.memory_id);
      if (!held || (asset.position ?? 0) < (held.position ?? 0)) cover.set(asset.memory_id, asset);
    }
    const items = selected.map((memory) => ({
      id: memory.id,
      title: memory.title,
      body: (memory.body || "").slice(0, 700),
      place: memory.place || "",
      memory_date: memory.memory_date || "",
      people: (memory.people || []).slice(0, 4),
      cover_asset_id: cover.get(memory.id)?.id || null,
      pinned: memory.moment_pinned === true,
      on_this_day: onThisDay(memory.memory_date, today),
    }));

    return {
      items,
      today,
      preferred_name: (profile.preferred_name || profile.full_name || "").trim(),
    };
  });

/**
 * A caregiver decides how one memory behaves in Moments. Pinned, in the usual
 * rotation, or kept out entirely. It changes nothing else about the memory.
 */
export const setMomentPreference = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ memory_id: z.string().min(1).max(80), mode: z.enum(["auto", "pinned", "excluded"]) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "edit");
    const db = base44.asServiceRole.entities;

    const memory = await db.Memory.get(data.memory_id).catch(() => null);
    if (!memory || memory.care_space_id !== access.space.id) {
      throw fail(404, "That memory could not be found.");
    }

    await db.Memory.update(memory.id, {
      moment_pinned: data.mode === "pinned",
      moment_excluded: data.mode === "excluded",
    });

    await audit(base44, access, {
      action: "memory.moments",
      resource_type: "memory",
      resource_id: memory.id,
      summary:
        data.mode === "pinned"
          ? "Pinned to the patient's Moments"
          : data.mode === "excluded"
            ? "Kept out of the patient's Moments"
            : "Returned to the usual Moments rotation",
    });

    return { mode: data.mode };
  });