import { entityPages } from "../entity-pages.js";

async function scopedAssets(entity, spaceId, memoryId) {
  const rows = [];
  for await (const row of entityPages(entity, { care_space_id: spaceId, memory_id: memoryId })) {
    if (row.care_space_id === spaceId && row.memory_id === memoryId) rows.push(row);
  }
  return rows;
}

/** Keep record IDs, not bearer URLs, so the usual access checks remain in force. */
export async function snapshotMemoryAssets(entity, spaceId, memoryId) {
  return (await scopedAssets(entity, spaceId, memoryId)).filter((row) => row.archived !== true).map((row) => row.id);
}

/** Restore only media belonging to this memory. All changes remain soft-archived. */
export async function restoreMemoryAssets(entity, spaceId, memoryId, assetIds, actor = "") {
  if (!Array.isArray(assetIds) || assetIds.some((id) => typeof id !== "string" || !id)) throw new Error("This version has no media history available.");
  const rows = await scopedAssets(entity, spaceId, memoryId);
  const available = new Set(rows.map((row) => row.id));
  const wanted = new Set(assetIds);
  if ([...wanted].some((id) => !available.has(id))) throw new Error("Some media in this version is not available.");
  const stamp = new Date().toISOString();
  const changes = rows.filter((row) => (row.archived === true) === wanted.has(row.id)).map((row) => wanted.has(row.id)
    ? { id: row.id, archived: false, archived_at: "", archived_by_name: "", archive_reason: "", archived_with_parent: false }
    : { id: row.id, archived: true, archived_at: stamp, archived_by_name: actor, archive_reason: "Replaced by an earlier memory version", archived_with_parent: false });
  if (changes.length) await entity.bulkUpdate(changes);
}
