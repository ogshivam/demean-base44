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

