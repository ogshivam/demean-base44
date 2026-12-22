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
      db.Memory.filter(
        { care_space_id: access.space.id, archived: { $ne: true }, visibility: { $ne: "caregiver" }, moment_excluded: { $ne: true } },
        { limit: 200 },
      ),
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

    // A family's own "comforting topics" and "interests" — the same fields
    // the companion already reads — give a memory priority in the rotation
    // without needing a caregiver to pin it by hand.
    const comfortingTerms = [...(profile.comforting_topics || []), ...(profile.interests || [])]
      .map((term) => String(term || "").trim().toLowerCase())
      .filter(Boolean);
    const isComforting = (memory) => {
      if (!comfortingTerms.length) return false;
      const haystack = `${memory.title} ${memory.place} ${(memory.tags || []).join(" ")}`.toLowerCase();
      return comfortingTerms.some((term) => haystack.includes(term));
    };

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
        comforting: isComforting(memory),
      }))
      .sort((a, b) => {
        const group = (item) => (item.pinned ? 0 : item.on_this_day ? 1 : item.comforting ? 2 : 3);
        const byGroup = group(a) - group(b);
        if (byGroup !== 0) return byGroup;
        return String(b.memory_date || "").localeCompare(String(a.memory_date || ""));
      });

    // Pinned and on-this-day memories come first, but uncapped they used to
    // starve the rotation entirely — a dozen pinned memories meant the other
    // 190 never had a turn. Overflow past the cap still shows, just alongside
    // the comforting memories rather than ahead of them permanently.
    const MAX_FEATURED = Math.max(1, MAX_MOMENTS - 4);
    const featuredAll = ordered.filter((item) => item.pinned || item.on_this_day);
    const featured = featuredAll.slice(0, MAX_FEATURED);
    const overflowFeatured = featuredAll.slice(MAX_FEATURED);

    // Comforting memories are placed right after what is featured, every
    // time — only the plain "rest" is rotated day to day.
    const comfortingPool = [...overflowFeatured, ...ordered.filter((item) => !item.pinned && !item.on_this_day && item.comforting)];
    const restPool = ordered.filter((item) => !item.pinned && !item.on_this_day && !item.comforting);
    const start = restPool.length ? dayHash(today) % restPool.length : 0;
    const rotatedRest = [...restPool.slice(start), ...restPool.slice(0, start)];

    const items = [...featured, ...comfortingPool, ...rotatedRest].slice(0, MAX_MOMENTS);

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
