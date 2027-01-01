/**
 * What a Care Library article must be before anybody can read it.
 *
 * The library is education-first writing about dementia, everyday care, family
 * relationships and caregiver wellbeing. Demean publishes it; Demean is not its
 * subject. These rules are what keeps that true, and what keeps a draft, an
 * unsafe body or a half-filled record from reaching a reader.
 *
 * No imports, so the rules can be tested on their own and so the same function
 * can validate a record whether it came from this repository or, later, from a
 * content entity in the builder.
 */

export const STATUSES = ["draft", "published"];
export const CATEGORIES = ["understanding-dementia", "everyday-care", "family-and-relationships", "caregiver-wellbeing"];

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Markdown only. Raw HTML never reaches the renderer — `react-markdown` ignores
 * it without `rehype-raw` — but a record carrying a tag is rejected rather than
 * quietly rendered as text: a body with a `<script>` in it is a record that was
 * written or imported wrongly, and that is worth failing loudly.
 */
const UNSAFE = [
  { pattern: /<\s*script/i, reason: "a <script> tag" },
  { pattern: /<\s*iframe/i, reason: "an <iframe> tag" },
  { pattern: /<\s*(style|object|embed|form|link|meta)\b/i, reason: "a raw HTML tag" },
  { pattern: /\son[a-z]+\s*=/i, reason: "an inline event handler" },
  { pattern: /javascript:/i, reason: "a javascript: URL" },
  { pattern: /data:text\/html/i, reason: "a data: HTML URL" },
];

/** An image must be a vetted local asset, never fetched from somewhere else. */
const LOCAL_ASSET = /^\/library\/[a-z0-9-]+\/[a-z0-9-]+\.(?:webp|jpg|png|svg)$/;

const isString = (value) => typeof value === "string" && value.trim().length > 0;

/**
 * Every problem with a record, as sentences. An empty array means it may be
 * stored; `isPublishable` decides separately whether it may be read.
 */
export function validateArticle(record) {
  const problems = [];
  const fail = (message) => problems.push(message);

  if (!record || typeof record !== "object") return ["The record is not an object."];

  if (!SLUG.test(String(record.slug || ""))) fail("slug must be lower-case words joined by single hyphens.");
  if (!STATUSES.includes(record.status)) fail(`status must be one of: ${STATUSES.join(", ")}.`);
  if (!CATEGORIES.includes(record.category)) fail(`category must be one of: ${CATEGORIES.join(", ")}.`);

  if (!isString(record.title) || record.title.length > 110) fail("title must be present and at most 110 characters.");
  if (!isString(record.description) || record.description.length < 50 || record.description.length > 200) {
    fail("description must be between 50 and 200 characters.");
  }
  if (!isString(record.author)) fail("author must be present.");
  if (!DATE.test(String(record.publishedOn || ""))) fail("publishedOn must be a YYYY-MM-DD date.");
  if (record.updatedOn && !DATE.test(String(record.updatedOn))) fail("updatedOn must be a YYYY-MM-DD date.");
  if (record.updatedOn && record.updatedOn < record.publishedOn) fail("updatedOn cannot be before publishedOn.");

  if (!isString(record.body) || record.body.length < 400) fail("body must be at least 400 characters of Markdown.");
  if (isString(record.body)) {
    for (const { pattern, reason } of UNSAFE) {
      if (pattern.test(record.body)) fail(`body contains ${reason}, which is not allowed.`);
    }
    // One H1 belongs to the page, from `title`. A body that declares its own
    // would give the page two.
    if (/^#\s/m.test(record.body)) fail("body must not contain a top-level '# ' heading; the title is the H1.");
  }

  if (!Array.isArray(record.sources) || record.sources.length < 1) fail("sources must list at least one reference.");
  else {
    record.sources.forEach((source, index) => {
      if (!isString(source?.name)) fail(`sources[${index}] needs a name.`);
      if (!/^https:\/\//.test(String(source?.url || ""))) fail(`sources[${index}].url must be an https URL.`);
    });
  }

  if (record.image !== undefined) {
    if (!LOCAL_ASSET.test(String(record.image?.src || ""))) {
      fail("image.src must be a vetted local asset under /library/.");
    }
    if (!isString(record.image?.alt)) fail("image.alt must describe the picture.");
  }

  if (record.related !== undefined && !Array.isArray(record.related)) fail("related must be a list of slugs.");

  return problems;
}

/** May a reader see it? Published, and valid. A draft is never public. */
export function isPublishable(record) {
  return record?.status === "published" && validateArticle(record).length === 0;
}

/**
 * Validate a whole batch the way an import has to: every row judged, nothing
 * committed on a partial failure, and a repeated slug reported rather than
 * silently overwriting the first one.
 */
export function validateBatch(records) {
  const rows = Array.isArray(records) ? records : [];
  const seen = new Map();
  const errors = [];

  rows.forEach((record, index) => {
    const problems = validateArticle(record);
    const slug = String(record?.slug || "");
    if (slug && seen.has(slug)) problems.push(`slug "${slug}" is already used by row ${seen.get(slug) + 1}.`);
    else if (slug) seen.set(slug, index);
    if (problems.length) errors.push({ row: index + 1, slug: slug || null, problems });
  });

  return { ok: errors.length === 0, accepted: errors.length ? [] : rows, errors };
}
