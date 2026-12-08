/**
 * Creating a reminder at most once per request.
 *
 * Base44 entities have no unique constraints, and the platform documents that
 * concurrent `upsert()` calls on the same key can create duplicate records —
 * measured on this app: two parallel upserts with one key produced two rows.
 * What the platform does give is per-document atomicity: a conditional
 * `updateMany()` is one conditional write, and only one caller sees
 * `updated: 1` (measured: 1 then 0 on the same filter). This module is built on
 * that, because it is the only atomic primitive available here.
 *
 *   1. A record already carrying the request key is a retry: return it, and
 *      refuse it if the details differ.
 *   2. Otherwise create one without overwriting an existing reminder.
 *   3. Read every row the key produced, keep the earliest, archive the rest.
 *   4. Claim the telling of it on the survivor with one conditional updateMany.
 *   5. Re-read to confirm the survivor is still the earliest before speaking.
 *
 * This is best-effort convergence, not a unique index or exactly-once delivery:
 * a losing concurrent write can leave an archived duplicate row behind, and a
 * very narrow interleaving can deliver the notification twice. Nothing here
 * claims exactly-once insertion into the table.
 *
 * No imports: the rules live here so the tests can run them against a fake
 * store, and every database handle is passed in.
 */

export const DUPLICATE_ARCHIVE_REASON = "duplicate of the same request";

const error = (status, message) => Object.assign(new Error(message), { status });

const blank = (value) => (value === undefined || value === null ? "" : value);

/** The request key is scoped to one care space and one person, so two people
 *  can never collide on the same client-generated id. */
export function buildRequestKey(spaceId, userId, requestId) {
  return requestId ? `${spaceId}:${userId}:${requestId}` : null;
}

/** A retry must be the same reminder; anything else is a reused id. */
export function detailsMatch(existing, payload) {
  if (!existing) return false;
  return Object.keys(payload || {}).every((key) => blank(existing[key]) === blank(payload[key]));
}

/** The earliest live row for a key wins; a fully archived set falls back to the first. */
export function pickCanonical(rows) {
  const list = [...(rows || [])].sort((a, b) =>
    String(a.created_date || "").localeCompare(String(b.created_date || "")) || String(a.id).localeCompare(String(b.id)));
  return list.find((row) => row.archived !== true) || list[0] || null;
}

async function readRequestRows(db, requestKey) {
  const page = await db.Reminder.filter({ creation_request_key: requestKey }, { sort: "created_date", limit: 10 });
  return page?.items || [];
}

async function archiveDuplicates(db, rows, canonical) {
  const archived = [];
  for (const row of rows) {
    if (row.id === canonical.id || row.archived === true) continue;
    await db.Reminder.update(row.id, {
      active: false,
      archived: true,
      archived_at: new Date().toISOString(),
      archived_by_name: "Demean",
      archive_reason: DUPLICATE_ARCHIVE_REASON,
    });
    archived.push(row.id);
  }
  return archived;
}

/** The one atomic step: a single conditional write on a single document. */
async function claimSettlement(db, row) {
  const claim = crypto.randomUUID();
  const now = new Date().toISOString();
  const staleBefore = new Date(Date.now() - 120000).toISOString();
  const filter = row.creation_notice_state === "sending"
    ? { id: row.id, creation_notice_state: "sending", creation_settled_at: { $lt: staleBefore } }
    : { id: row.id, creation_settled: { $ne: true } };
  const result = await db.Reminder.updateMany(filter, {
    $set: { creation_settled: true, creation_settled_at: now, creation_notice_state: "sending", creation_notice_claim: claim },
  });
  return result?.updated === 1 ? claim : null;
}

/** The reminder exists; only the telling of it failed. Let a retry try again. */
async function releaseSettlement(db, id, claim, message) {
  await db.Reminder.updateMany(
    { id, creation_notice_state: "sending", creation_notice_claim: claim },
    { $set: { creation_settled: false, creation_notice_state: "pending", creation_notice_error: String(message || "").slice(0, 200) } },
  ).catch(() => {});
}

export async function settleReminderNotice(db, requestKey, row, notice) {
  if (row.creation_notice_state === "sent" || (row.creation_settled === true && !row.creation_notice_state)) return true;
  const claim = await claimSettlement(db, row);
  if (!claim) return false;

  // Only the survivor may speak, and only if it is still the survivor now.
  const canonical = pickCanonical(await readRequestRows(db, requestKey));
  if (!canonical || canonical.id !== row.id) {
    await releaseSettlement(db, row.id, claim, "superseded by an earlier record for the same request");
    return false;
  }

  try {
    if (notice) await notice(canonical);
    await db.Reminder.updateMany(
      { id: row.id, creation_notice_state: "sending", creation_notice_claim: claim },
      { $set: { creation_notice_state: "sent" } },
    );
  } catch (failure) {
    await releaseSettlement(db, row.id, claim, failure?.message || "The reminder could not be announced.");
    return false;
  }
  return true;
}

/**
 * The whole create path. Permission is enforced here as well as by the caller,
 * so no route or tool can reach the write by forgetting a check.
 */
export async function createReminderOnce({ db, access, userId, payload, requestId, record, notice }) {
  if (!access?.can?.("reminders", "create")) throw error(403, "You cannot add reminders in this care space.");
  const spaceId = access.space?.id;
  if (!spaceId) throw error(403, "You do not have access to a care space yet.");

  const base = { ...record, ...payload, care_space_id: spaceId };
  const requestKey = buildRequestKey(spaceId, userId, requestId);

  if (!requestKey) {
    const created = await db.Reminder.create(base);
    if (!created?.id) throw error(503, "Could not confirm the reminder. Please check your reminders before trying again.");
    if (notice) await notice(created).catch(() => {});
    return { id: created.id, reused: false, settled: true, duplicates: [] };
  }

  const before = await readRequestRows(db, requestKey);
  const found = pickCanonical(before);
  if (found) {
    if (!detailsMatch(found, payload)) throw error(409, "This request was already used for a different reminder.");
    const duplicates = await archiveDuplicates(db, before, found);
    const settled = await settleReminderNotice(db, requestKey, found, notice);
    return { id: found.id, reused: true, settled, duplicates };
  }

  // A create cannot overwrite an earlier request that races with this one.
  const mine = await db.Reminder.create({ ...base, creation_request_key: requestKey, creation_notice_state: "pending" });
  if (!mine?.id) throw error(503, "Could not confirm the reminder. Please check your reminders before trying again.");

  const rows = await readRequestRows(db, requestKey);
  const canonical = pickCanonical(rows) || mine;
  const duplicates = await archiveDuplicates(db, rows, canonical);
  if (canonical.id !== mine.id && !detailsMatch(canonical, payload)) {
    throw error(409, "This request was already used for a different reminder.");
  }
  const settled = await settleReminderNotice(db, requestKey, canonical, notice);
  return { id: canonical.id, reused: canonical.id !== mine.id, settled, duplicates };
}