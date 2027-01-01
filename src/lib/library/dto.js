/**
 * The public shape of an article: a whitelist, not a redaction.
 *
 * Building a reader payload by removing fields means every field added to the
 * editorial record is public until somebody remembers to remove it too. This
 * builds the payload from a fixed list instead, so a new editorial field is
 * private by default and appears to a reader only when somebody adds it here
 * on purpose.
 *
 * Never in here, at any point: the approval block, reviewer notes, the
 * approving administrator's id or email, the working body of a pending
 * revision, import keys, run ids, or any entity row as stored.
 */

/** Exactly what a reader's HTML and hydration payload may contain. */
export const PUBLIC_FIELDS = [
  "slug",
  "category",
  "title",
  "description",
  "author",
  "body",
  "publishedOn",
  "updatedOn",
  "readingMinutes",
  "related",
  "sources",
  "image",
  "reviewerCredit",
];

const SOURCE_FIELDS = ["name", "url", "publisher", "retrievedOn"];
const IMAGE_FIELDS = ["src", "alt", "width", "height", "srcSet"];

const pick = (source, fields) =>
  fields.reduce((out, field) => (source?.[field] === undefined || source?.[field] === null ? out : { ...out, [field]: source[field] }), {});

/**
 * The projection stored in `LibraryPublishedArticle` when an article is
 * published. `reviewerCredit` is present only when the reviewer agreed to be
 * named: consenting to review is not consenting to be published as a byline.
 */
export function publishedRowFrom(record, { contentHash }) {
  const credit = record.approval?.creditPublicly
    ? {
        name: record.approval.reviewerName,
        credential: record.approval.reviewerCredential,
        reviewedOn: record.approval.reviewedOn,
      }
    : null;

  return {
    slug: record.slug,
    category: record.category,
    title: record.title,
    description: record.description,
    author: record.author,
    body: record.body,
    published_on: record.publishedOn,
    updated_on: record.updatedOn || "",
    reading_minutes: record.readingMinutes || 0,
    related: Array.isArray(record.related) ? record.related : [],
    sources: (Array.isArray(record.sources) ? record.sources : []).map((source) => pick(source, SOURCE_FIELDS)),
    image: record.image ? pick(record.image, IMAGE_FIELDS) : null,
    reviewer_credit: credit,
    content_hash: contentHash,
  };
}

/** A stored public row, as the reader sees it. The entity row never escapes. */
export function publicArticleFrom(row) {
  if (!row) return null;
  const article = {
    slug: row.slug,
    category: row.category,
    title: row.title,
    description: row.description,
    author: row.author,
    body: row.body,
    publishedOn: row.published_on,
    status: "published",
  };
  if (row.updated_on) article.updatedOn = row.updated_on;
  if (row.reading_minutes) article.readingMinutes = row.reading_minutes;
  if (Array.isArray(row.related) && row.related.length) article.related = row.related;
  article.sources = (Array.isArray(row.sources) ? row.sources : []).map((source) => pick(source, SOURCE_FIELDS));
  if (row.image?.src) article.image = pick(row.image, IMAGE_FIELDS);
  if (row.reviewer_credit?.name) {
    article.reviewerCredit = pick(row.reviewer_credit, ["name", "credential", "reviewedOn"]);
  }
  return article;
}

/** Everything a payload carries that it should not. Empty, or it is a bug. */
export function leakedFields(payload) {
  const seen = [];
  const walk = (value, path) => {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) return value.forEach((entry, index) => walk(entry, `${path}[${index}]`));
    for (const [key, child] of Object.entries(value)) {
      if (/^(approval|approvedBy|approvedByEmail|approvedByUserId|reviewerNotes|notes|import_key|importKey|import_run_id|content_hash|contentHash|published_hash|publishedHash|last_edited_by|lastEditedBy|revision|unpublished_reason)$/.test(key)) {
        seen.push(`${path}.${key}`);
      }
      // An entity row always carries an id and a created_date; a DTO never does.
      if (key === "id" || key === "created_date" || key === "updated_date" || key === "created_by" || key === "created_by_id") {
        seen.push(`${path}.${key}`);
      }
      walk(child, `${path}.${key}`);
    }
  };
  walk(payload, "payload");
  return seen;
}
