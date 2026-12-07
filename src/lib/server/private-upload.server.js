/** Only server-created records prove that this caller uploaded these files here. */
export async function requireOwnedUploads(db, access, user, purpose, uris) {
  const unique = [...new Set((uris || []).filter(Boolean))];
  if (!unique.length) return;
  const page = await db.PrivateUpload.filter({
    care_space_id: access.space.id,
    user_id: user.id,
    purpose,
    file_uri: { $in: unique },
  }, { limit: unique.length });
  const allowed = new Set((page.items || []).map((row) => row.file_uri));
  if (unique.some((uri) => !allowed.has(uri))) {
    throw Object.assign(new Error("A file could not be verified. Please upload it again."), { status: 403 });
  }
}
