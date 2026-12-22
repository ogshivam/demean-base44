import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { audit, fail, requireMember, zonedNow } from "@/lib/server/access.server";
import { isMomentEligible } from "@/lib/moment-eligibility";

const MAX_MOMENTS = 12;
const dayHash = (value) => [...value].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) % 100000, 0);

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

    const [memoryPage, profilePage] = await Promise.all([
      db.Memory.filter({ care_space_id: access.space.id, archived: { $ne: true } }, { limit: 200 }),
      db.PatientProfile.filter({ care_space_id: access.space.id }, { limit: 1 }),
    ]);

    // The one predicate for "excluded from automatic retrieval", shared with
    // Today's memory-of-the-day pick — see src/lib/moment-eligibility.js.
    const memories = (memoryPage.items || []).filter(isMomentEligible);
    const profile = profilePage.items?.[0] || {};
    const ids = memories.map((memory) => memory.id);

    const assetPage = ids.length
      ? await db.MemoryAsset.filter(
          { care_space_id: access.space.id, memory_id: { $in: ids }, kind: "image", archived: { $ne: true } },
          { limit: 400 },
        )
      : { items: [] };

    // One photograph per memory: the lowest position wins, exactly as the library does it.
    const cover = new Map();
    for (const asset of assetPage.items || []) {
      if (!asset.file_uri) continue;
      const held = cover.get(asset.memory_id);
      if (!held || (asset.position ?? 0) < (held.position ?? 0)) cover.set(asset.memory_id, asset);
    }

    const ordered = memories
      .map((memory) => ({
        id: memory.id,
        title: memory.title,
        body: (memory.body || "").slice(0, 700),
        place: memory.place || "",
        memory_date: memory.memory_date || "",
        people: (memory.people || []).slice(0, 4),
        cover_asset_id: cover.get(memory.id)?.id || null,
        pinned: memory.moment_pinned === true,
        on_this_day: onThisDay(memory.memory_date, today),
      }))
      .sort((a, b) => {
        const group = (item) => (item.pinned ? 0 : item.on_this_day ? 1 : 2);
        const byGroup = group(a) - group(b);
        if (byGroup !== 0) return byGroup;
        return String(b.memory_date || "").localeCompare(String(a.memory_date || ""));
      });
    const featured = ordered.filter((item) => item.pinned || item.on_this_day);
    const rotating = ordered.filter((item) => !item.pinned && !item.on_this_day);
    const start = rotating.length ? dayHash(today) % rotating.length : 0;
    const items = [...featured, ...rotating.slice(start), ...rotating.slice(0, start)].slice(0, MAX_MOMENTS);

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
