/**
 * The Care Library's editorial pipeline.
 *
 * Every function here takes the entity client as an argument rather than
 * reaching for one, so the whole import → review → publish → unpublish cycle
 * can be exercised against an in-memory double. That is not only convenient:
 * the rules being tested are the ones that decide whether unreviewed health
 * writing reaches a reader, and they should be provable without spending Base44
 * credits or touching a real app.
 *
 * Authorization is not here. Every caller is an administrator by the time it
 * gets this far, because `src/lib/fns/library.js` runs `requireAdmin` first and
 * the one public entry point reads published snapshots only.
 */
import { contentHash } from "../library/hash.js";
import { approvalCoversContent, isPublishable, todayUtc, validateArticle, validateBatch } from "../library/schema.js";

/**
 * The same shape `access.server.js` produces, defined here rather than imported
 * from it. That module resolves care-space membership and pulls in half the
 * permission layer with it, and this one deliberately has nothing to do with a
 * care space — importing it would both be the wrong dependency and make this
 * file untestable outside the bundler, which is how the cycle test runs.
 */
const fail = (status, message) => Object.assign(new Error(message), { status, code: status === 403 ? "FORBIDDEN" : "BAD_REQUEST" });

/** The fields a revision is made of. Editorial state is not one of them. */
const CONTENT_FIELDS = [
  "slug",
  "category",
  "title",
  "description",
  "author",
  "body",
  "sources",
  "claims",
  "related",
  "image",
  "reading_minutes",
  "published_on",
  "updated_on",
];

/** The entity's snake_case on one side, the schema's camelCase on the other. */
export function toRecord(row) {
  if (!row) return null;
  return {
    slug: row.slug,
    status: row.status,
    category: row.category,
    title: row.title,
    description: row.description,
    author: row.author,
    body: row.body,
    revision: row.revision,
    publishedOn: row.published_on,
    ...(row.updated_on ? { updatedOn: row.updated_on } : {}),
    ...(row.reading_minutes ? { readingMinutes: row.reading_minutes } : {}),
    ...(row.related ? { related: row.related } : {}),
    sources: row.sources,
    ...(row.claims ? { claims: row.claims } : {}),
    ...(row.image ? { image: row.image } : {}),
    ...(row.approval ? { approval: row.approval } : {}),
  };
}

const firstItem = (page) => (Array.isArray(page?.items) ? page.items[0] : Array.isArray(page) ? page[0] : null) || null;

async function bySlug(db, slug) {
  const page = await db.LibraryArticle.filter({ slug }, { limit: 2 });
  return firstItem(page);
}

/**
 * Save the working copy.
 *
 * Writing content raises the revision and recomputes the hash, which is how an
 * approval given for the previous text stops covering this one. The approval is
 * deliberately left in place rather than cleared: a reader can then see that
 * the article was reviewed, at which revision, and that it has been edited
 * since — and `publish` still refuses it, because it compares hashes.
 */
export async function saveArticle(db, input, { actorEmail = "", now = new Date() } = {}) {
  const existing = await bySlug(db, input.slug);
  const draft = {
    ...CONTENT_FIELDS.reduce((out, field) => (input[field] === undefined ? out : { ...out, [field]: input[field] }), {}),
  };
  const merged = { ...(existing || {}), ...draft, slug: input.slug };
  const record = toRecord({ ...merged, status: input.status || existing?.status || "draft", revision: existing?.revision || 1 });

  const problems = validateArticle(record, { today: todayUtc(now) });
  if (problems.length) throw fail(422, problems.join(" "));

  const hash = await contentHash(record);
  const unchanged = existing && existing.content_hash === hash;
  const payload = {
    ...merged,
    status: input.status || existing?.status || "draft",
    content_hash: hash,
    revision: unchanged ? existing.revision : (existing?.revision || 0) + 1,
    // Stamped only once the article is live. Before that it would be a date
    // shown to nobody, and on a scheduled piece it would sit before the
    // publication date it is supposed to follow.
    updated_on: input.updated_on || (existing?.status === "published" ? todayUtc(now) : merged.updated_on || ""),
  };
  if (!existing) payload.revision = 1;

  const saved = existing
    ? await db.LibraryArticle.update(existing.id, { ...payload, last_edited_by: actorEmail })
    : await db.LibraryArticle.create({ ...payload, last_edited_by: actorEmail });
  return { article: saved, changed: !unchanged };
}

/**
 * Record a reviewer's sign-off against the text as it stands right now.
 *
 * The hash is taken from the stored record, never from the caller: an approval
 * that trusted a hash in the request body would let somebody approve text they
 * had not read by sending the old one.
 */
export async function approveRevision(db, { slug, reviewer }, { actor = {}, now = new Date() } = {}) {
  const row = await bySlug(db, slug);
  if (!row) throw fail(404, "No such article.");

  const record = toRecord(row);
  const hash = await contentHash(record);
  const approval = {
    contentHash: hash,
    revision: row.revision,
    reviewerName: reviewer.reviewerName,
    reviewerCredential: reviewer.reviewerCredential,
    reviewerAffiliation: reviewer.reviewerAffiliation,
    reviewedOn: reviewer.reviewedOn || todayUtc(now),
    approvedByUserId: actor.id || "",
    approvedByEmail: actor.email || "",
    ...(reviewer.notes ? { notes: reviewer.notes } : {}),
  };

  const problems = validateArticle({ ...record, status: "approved", approval }, { today: todayUtc(now) });
  if (problems.length) throw fail(422, problems.join(" "));

  return db.LibraryArticle.update(row.id, { status: "approved", approval, content_hash: hash });
}

/**
 * Publish: freeze the approved text into the snapshot a reader gets.
 *
 * Three refusals, in order, and none of them is "the status says approved":
 * a status can be set, while a hash has to match the bytes. The article must
 * carry an approval for exactly this content, must pass validation as a
 * published record, and must have reached its publication date.
 */
export async function publishArticle(db, { slug }, { now = new Date() } = {}) {
  const today = todayUtc(now);
  const row = await bySlug(db, slug);
  if (!row) throw fail(404, "No such article.");

  const record = toRecord(row);
  const hash = await contentHash(record);
  if (!approvalCoversContent(record, hash)) {
    throw fail(409, "This article has been edited since it was approved. It needs reviewing again before it can be published.");
  }

  const candidate = { ...record, status: "published" };
  const problems = validateArticle(candidate, { today });
  if (problems.length) throw fail(422, problems.join(" "));
  if (candidate.publishedOn > today) throw fail(409, `This article is scheduled for ${candidate.publishedOn} and cannot be published before then.`);

  return db.LibraryArticle.update(row.id, {
    status: "published",
    published_snapshot: candidate,
    published_hash: hash,
    published_at: new Date(now).toISOString(),
    unpublished_at: "",
    unpublished_reason: "",
  });
}

/**
 * Withdraw a published article.
 *
 * The snapshot is emptied, so the reader, the sitemap and the indexing
 * allowlist all stop listing it in the same breath; the working copy and the
 * approval stay, so the article can be revised and reviewed rather than
 * rewritten. The status is `unpublished`, not `draft`: a reader's 404 should
 * not be the only record that something was once here.
 */
export async function unpublishArticle(db, { slug, reason }, { now = new Date() } = {}) {
  const row = await bySlug(db, slug);
  if (!row) throw fail(404, "No such article.");
  return db.LibraryArticle.update(row.id, {
    status: "unpublished",
    published_snapshot: null,
    published_hash: "",
    unpublished_at: new Date(now).toISOString(),
    unpublished_reason: reason || "",
  });
}

/**
 * Import a batch.
 *
 * Validated as a whole first: a batch with one bad row writes nothing, so a
 * half-finished import cannot leave the library in a state nobody chose. Then
 * each row is matched on `slug` and skipped when its content hash already
 * matches, which makes a repeat of the same manifest a no-op rather than a
 * stack of revisions. The run is claimed by `idempotencyKey` before anything is
 * written, so running the same import twice returns the first run's receipt.
 */
export async function importArticles(db, { idempotencyKey, records }, { actor = {}, now = new Date() } = {}) {
  const existingRun = firstItem(await db.LibraryRun.filter({ kind: "import", idempotency_key: idempotencyKey }, { limit: 2 }));
  if (existingRun) return { run: existingRun, replayed: true };

  const today = todayUtc(now);
  // An import never publishes. Whatever a manifest claims its status is, it
  // arrives as a draft and goes through review like everything else.
  const incoming = (records || []).map((record) => ({ ...record, status: "draft", revision: 1 }));
  const batch = validateBatch(incoming, { today });
  if (!batch.ok) {
    throw fail(422, JSON.stringify({ message: "Nothing was imported. Fix every row and try again.", errors: batch.errors }));
  }

  const run = await db.LibraryRun.create({
    kind: "import",
    idempotency_key: idempotencyKey,
    status: "claimed",
    started_at: new Date(now).toISOString(),
    actor_user_id: actor.id || "",
    actor_email: actor.email || "",
    attempts: 1,
  });

  const results = [];
  for (const record of batch.accepted) {
    const hash = await contentHash(record);
    const existing = await bySlug(db, record.slug);
    if (existing && existing.content_hash === hash) {
      results.push({ slug: record.slug, outcome: "unchanged", detail: "Already imported, byte for byte." });
      continue;
    }
    const saved = await saveArticle(
      db,
      {
        slug: record.slug,
        category: record.category,
        title: record.title,
        description: record.description,
        author: record.author,
        body: record.body,
        sources: record.sources,
        claims: record.claims,
        related: record.related,
        image: record.image,
        reading_minutes: record.readingMinutes,
        published_on: record.publishedOn,
      },
      { actorEmail: actor.email, now },
    );
    await db.LibraryArticle.update(saved.article.id, { import_key: idempotencyKey, import_run_id: run.id });
    results.push({ slug: record.slug, outcome: existing ? "updated" : "created", detail: `revision ${saved.article.revision}` });
  }

  const counts = results.reduce((out, result) => ({ ...out, [result.outcome]: (out[result.outcome] || 0) + 1 }), {});
  const finished = await db.LibraryRun.update(run.id, {
    status: "succeeded",
    finished_at: new Date(now).toISOString(),
    results,
    counts,
  });
  return { run: finished, replayed: false };
}

/**
 * The scheduled pass: publish approved revisions whose date has arrived.
 *
 * Disabled unless an administrator turns it on, capped per day, claimed by a
 * single key so two overlapping runs cannot both publish, and bounded in what
 * it retries — a row that fails is recorded and left alone rather than
 * attempted again inside the same pass. It spends no AI credits and makes no
 * model calls; publishing is a copy, not a judgement.
 */
export async function publishDue(db, { now = new Date(), maxAttempts = 3 } = {}) {
  const today = todayUtc(now);
  const settings = firstItem(await db.LibrarySettings.filter({}, { limit: 1 }));
  if (!settings?.scheduled_publishing_enabled) {
    return { skipped: "disabled", published: 0, reason: settings?.paused_reason || "Scheduled publishing is switched off." };
  }

  const key = `publish:${today}`;
  const claimed = firstItem(await db.LibraryRun.filter({ kind: "publish", idempotency_key: key }, { limit: 2 }));
  if (claimed && claimed.status !== "failed") return { skipped: "already-ran", run: claimed, published: 0 };
  if (claimed && (claimed.attempts || 1) >= maxAttempts) return { skipped: "attempts-exhausted", run: claimed, published: 0 };

  const run = claimed
    ? await db.LibraryRun.update(claimed.id, { status: "claimed", attempts: (claimed.attempts || 1) + 1 })
    : await db.LibraryRun.create({ kind: "publish", idempotency_key: key, status: "claimed", started_at: new Date(now).toISOString(), attempts: 1 });

  const cap = Math.max(0, Number(settings.daily_publish_cap ?? 2));
  const page = await db.LibraryArticle.filter({ status: "approved" }, { limit: 50 });
  const candidates = (page.items || []).filter((row) => (row.published_on || "9999-12-31") <= today).slice(0, cap);

  const results = [];
  for (const row of candidates) {
    try {
      await publishArticle(db, { slug: row.slug }, { now });
      results.push({ slug: row.slug, outcome: "published", detail: row.published_on });
    } catch (error) {
      // Recorded, not retried. A refusal here is almost always "edited since
      // approval", which a later attempt cannot fix either.
      results.push({ slug: row.slug, outcome: "refused", detail: String(error?.message || error).slice(0, 300) });
    }
  }

  const published = results.filter((result) => result.outcome === "published").length;
  const finished = await db.LibraryRun.update(run.id, {
    status: "succeeded",
    finished_at: new Date(now).toISOString(),
    results,
    counts: { published, refused: results.length - published, considered: (page.items || []).length, cap },
  });
  return { run: finished, published, results };
}

/**
 * What a reader may see. The only function here an anonymous visitor reaches,
 * and the only one that returns anything: published status, a snapshot, and a
 * snapshot that still validates as publishable on the day it is asked for.
 */
export async function readPublished(db, { today = todayUtc() } = {}) {
  const page = await db.LibraryArticle.filter({ status: "published" }, { limit: 200 });
  return (page.items || [])
    .map((row) => row.published_snapshot)
    .filter((snapshot) => snapshot && isPublishable(snapshot, { today }))
    .sort((a, b) => b.publishedOn.localeCompare(a.publishedOn));
}
