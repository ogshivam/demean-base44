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
import { publicArticleFrom, publishedRowFrom } from "../library/dto.js";
import { approvalCoversContent, isPublishable, isReadable, todayUtc, validateArticle, validateBatch } from "../library/schema.js";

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

const items = (page) => (Array.isArray(page?.items) ? page.items : Array.isArray(page) ? page : []);
const firstItem = (page) => items(page)[0] || null;

/**
 * Claim a run, without pretending a read-then-create is a lock.
 *
 * Checking for an existing key and then creating one if there is none is two
 * operations with a gap, and two callers can both pass the check. This instead
 * always creates its row and then looks at every row carrying the key: the
 * oldest one wins, ties broken on id, and a caller that did not win deletes
 * nothing and does no work. Both callers end up agreeing on which run is the
 * run, which is what the lock was for.
 *
 * It is not a transaction. Two simultaneous claims can both write a row and one
 * is then ignored, so a `LibraryRun` table may hold an abandoned `claimed` row.
 * That is the trade a store without unique constraints forces, and it is the
 * safe direction: the failure is a spare receipt, not a double publication.
 */
async function claimRun(db, { kind, idempotencyKey, now, actor = {} }) {
  const existing = items(await db.LibraryRun.filter({ kind, idempotency_key: idempotencyKey }, { limit: 20 }));
  const winnerOf = (rows) =>
    [...rows].sort((a, b) => String(a.created_date || "").localeCompare(String(b.created_date || "")) || String(a.id).localeCompare(String(b.id)))[0];

  if (existing.length) return { run: winnerOf(existing), mine: false };

  const mine = await db.LibraryRun.create({
    kind,
    idempotency_key: idempotencyKey,
    status: "claimed",
    started_at: new Date(now).toISOString(),
    actor_user_id: actor.id || "",
    actor_email: actor.email || "",
    attempts: 1,
  });

  const all = items(await db.LibraryRun.filter({ kind, idempotency_key: idempotencyKey }, { limit: 20 }));
  const winner = winnerOf(all.length ? all : [mine]);
  return { run: winner, mine: winner.id === mine.id };
}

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

  // Two editors, one article. A caller that loaded revision 3 sends the hash it
  // loaded; if the stored hash has moved on, the save is refused rather than
  // overwriting work the caller never saw. Omitting it is allowed for an
  // import, which is not editing somebody else's open form.
  if (input.expectedHash !== undefined && existing && existing.content_hash !== input.expectedHash) {
    throw fail(409, "Somebody else has edited this article since you opened it. Reload it and make your change again.");
  }
  if (input.expectedHash !== undefined && !existing) throw fail(404, "No such article.");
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
    creditPublicly: reviewer.creditPublicly === true,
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

  // The reader's copy is a whitelisted projection in its own table, written
  // before the editorial row is marked published: if the second write fails,
  // the article is readable and the admin screen says it is not, which is the
  // safe way round. The opposite order would claim published and serve nothing.
  const existingPublic = firstItem(await db.LibraryPublishedArticle.filter({ slug }, { limit: 2 }));
  const publicRow = publishedRowFrom(candidate, { contentHash: hash });
  if (existingPublic) await db.LibraryPublishedArticle.update(existingPublic.id, publicRow);
  else await db.LibraryPublishedArticle.create(publicRow);
  bumpPublicVersion();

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

  // The reader's copy goes first. Until it is gone the article is still being
  // served, so this is the order that makes withdrawal mean withdrawal.
  for (const existing of items(await db.LibraryPublishedArticle.filter({ slug }, { limit: 5 }))) {
    await db.LibraryPublishedArticle.delete(existing.id);
  }
  bumpPublicVersion();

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
  const today = todayUtc(now);
  // An import never publishes. Whatever a manifest claims its status is, it
  // arrives as a draft and goes through review like everything else.
  const incoming = (records || []).map((record) => ({ ...record, status: "draft", revision: 1 }));
  const batch = validateBatch(incoming, { today });
  if (!batch.ok) {
    throw fail(422, JSON.stringify({ message: "Nothing was imported. Fix every row and try again.", errors: batch.errors }));
  }

  const { run, mine } = await claimRun(db, { kind: "import", idempotencyKey, now, actor });
  // Somebody else holds this key. Their run is the run; this caller reports it
  // and writes nothing, which is what makes a retry after a timeout safe.
  if (!mine) return { run, replayed: true };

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
  const { run: claim, mine } = await claimRun(db, { kind: "publish", idempotencyKey: key, now });
  // One pass per day. A caller that did not win the claim stops here, and so
  // does a caller that finds the day's run already finished.
  if (!mine) return { skipped: "already-ran", run: claim, published: 0 };
  if (claim.status === "succeeded") return { skipped: "already-ran", run: claim, published: 0 };
  if (claim.status === "failed" && (claim.attempts || 1) >= maxAttempts) {
    return { skipped: "attempts-exhausted", run: claim, published: 0 };
  }

  const run =
    claim.status === "failed" ? await db.LibraryRun.update(claim.id, { status: "claimed", attempts: (claim.attempts || 1) + 1 }) : claim;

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
 * The reader's data, and nothing else.
 *
 * Reads `LibraryPublishedArticle`, whose rows are already a public projection,
 * through whichever client the caller hands in — the anonymous reader passes
 * the visitor client, not the service role, so row-level security is what
 * permits the read rather than a bypass of it.
 *
 * Fails closed. A failed entity read throws; it never falls back to a copy held
 * anywhere else, because the copy it would fall back to is exactly the article
 * somebody has just withdrawn.
 */

const PAGE_SIZE = 12;
const MAX_PAGE_SIZE = 24;
/** Enough to spare a burst of crawler traffic; short enough that a withdrawal
 *  is not served for long. One minute is the same window the app already uses
 *  for its other read caches. */
const CACHE_MS = 60_000;

// Per-isolate. `workerd` runs many, so a publish clears this instance's copy at
// once and other instances inside a minute. That is the ceiling, and it is why
// the cache is a minute rather than an hour.
// ponytail: per-isolate cache, move to a KV or a cache-tag purge if a minute
// of staleness after a withdrawal ever matters more than the reads it saves.
let publicCache = null;
let publicVersion = 0;

export function bumpPublicVersion() {
  publicVersion += 1;
  publicCache = null;
}

/** For tests, and for a worker that wants a cold read. */
export function clearPublicCache() {
  publicCache = null;
}

async function allPublished(db, { now }) {
  if (publicCache && publicCache.version === publicVersion && Date.now() - publicCache.at < CACHE_MS) {
    return publicCache.rows;
  }
  // Bounded: 200 articles is far beyond anything this library will hold, and a
  // limit is what stops one bad row count becoming an unbounded read.
  const page = await db.LibraryPublishedArticle.filter({}, { limit: 200 });
  const today = todayUtc(now);
  const rows = items(page)
    .map((row) => publicArticleFrom(row))
    // Verified again here. A row in this table should already be readable, and
    // the reader still refuses anything that is not: a future date, a malformed
    // record, an unsafe body, an image belonging to another article.
    .filter((article) => article && isReadable(article, { today }))
    .sort((a, b) => b.publishedOn.localeCompare(a.publishedOn));

  publicCache = { rows, at: Date.now(), version: publicVersion };
  return rows;
}

/** One page of the hub, newest first. */
export async function readPublishedPage(db, { page = 1, pageSize = PAGE_SIZE, now = new Date() } = {}) {
  const size = Math.min(Math.max(1, Number(pageSize) || PAGE_SIZE), MAX_PAGE_SIZE);
  const rows = await allPublished(db, { now });
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(Math.max(1, Math.floor(Number(page) || 1)), pages);
  return {
    articles: rows.slice((current - 1) * size, current * size),
    page: current,
    pages,
    total: rows.length,
  };
}

/** One article plus the published ones it links to. Null for anything else. */
export async function readPublishedOne(db, { slug, now = new Date() } = {}) {
  if (typeof slug !== "string" || !slug) return null;
  const rows = await allPublished(db, { now });
  const article = rows.find((entry) => entry.slug === slug);
  if (!article) return null;
  const related = (article.related || []).map((other) => rows.find((entry) => entry.slug === other)).filter(Boolean);
  return {
    article,
    // Summaries only: the related list renders a title and a description, and
    // shipping three more full article bodies in the hydration payload of every
    // article page is three times the HTML for nothing.
    related: related.map(({ slug: relatedSlug, title, description, category }) => ({ slug: relatedSlug, title, description, category })),
  };
}

/** Every published URL, for the sitemap. The same data, bounded the same way. */
export async function readPublishedPaths(db, { now = new Date() } = {}) {
  const rows = await allPublished(db, { now });
  return rows.map((article) => ({ slug: article.slug, lastmod: article.updatedOn || article.publishedOn }));
}
