/**
 * What a Care Library article must be before anybody can read it.
 *
 * The library is education-first writing about dementia, everyday care, family
 * relationships and caregiver wellbeing. Demean publishes it; Demean is not its
 * subject. These rules are what keeps that true, and what keeps a draft, an
 * unsafe body, an unreviewed claim or a half-filled record from reaching a
 * reader.
 *
 * The only import is a Markdown parser. Validating a body by regular expression
 * was the earlier approach and it was wrong in both directions: `/^#\s/m` never
 * saw a Setext heading, and a `<script>` written inside a fenced code block was
 * rejected even though it is literally just text. The parser answers both
 * questions correctly, and the same function validates a record whether it came
 * from a fixture, a batch import or the content entity.
 */
import { fromMarkdown } from "mdast-util-from-markdown";

/**
 * The editorial states, in the order a record moves through them.
 *
 * `draft` is being written. `in_review` is waiting for a reviewer. `approved`
 * has a reviewer's sign-off recorded against a specific revision. `published`
 * is readable by anybody. `unpublished` was published and has been withdrawn —
 * a distinct state from `draft`, because a withdrawn article keeps its history
 * and its URL must keep answering 404 rather than coming back by accident.
 */
export const STATUSES = ["draft", "in_review", "approved", "published", "unpublished"];

/** Only these two let a reader see the article. */
export const READABLE_STATUSES = ["published"];

export const CATEGORIES = ["understanding-dementia", "everyday-care", "family-and-relationships", "caregiver-wellbeing"];

/**
 * Health and safety material needs a qualified reviewer. The credential is
 * recorded so a reader can check it, and so nobody can sign off on clinical
 * guidance by being an editor. A reviewer is never invented: a record with no
 * real reviewer stays in `in_review` forever, which is the correct outcome.
 */
export const REVIEWER_CREDENTIALS = [
  "registered-nurse",
  "physician",
  "geriatrician",
  "psychiatrist",
  "clinical-psychologist",
  "occupational-therapist",
  "registered-social-worker",
];

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const IMAGE_EXTENSION = /\.(?:webp|jpg|jpeg|png|avif)$/;

const isString = (value) => typeof value === "string" && value.trim().length > 0;

/**
 * A real calendar date, not merely four-two-two digits. `2027-02-31` matched the
 * old pattern and would have been stored, then formatted into whatever the
 * reader's locale made of it.
 */
export function isCalendarDate(value) {
  if (!DATE.test(String(value || ""))) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** Today in UTC. Taken as an argument everywhere so tests are not clock-dependent. */
export const todayUtc = (now = new Date()) => new Date(now).toISOString().slice(0, 10);

/**
 * An image must be a vetted asset belonging to *this* article, or a URL on the
 * approved public storage host. The earlier pattern accepted
 * `/library/<any-other-slug>/...`, so one article could point at another's
 * directory — harmless today, a way to smuggle an unreviewed picture onto a
 * reviewed page tomorrow.
 *
 * Remote inline images are refused outright. A third-party host sees the
 * reader's IP address and can swap the picture after review; neither is
 * acceptable on a page about somebody's mother. The storage host is the one
 * exception, because approved assets are uploaded there by the import.
 */
export const ASSET_HOST = "assets.demean.online";

export function imageProblems(image, slug, { inline = false } = {}) {
  const problems = [];
  const src = String(image?.src || "");

  if (!src) problems.push("image.src is missing.");
  else if (src.startsWith("/")) {
    if (!src.startsWith(`/library/${slug}/`)) problems.push(`image.src must live under /library/${slug}/.`);
    else if (!IMAGE_EXTENSION.test(src)) problems.push("image.src must be a .webp, .avif, .jpg or .png file.");
    else if (src.includes("..")) problems.push("image.src must not contain a path traversal.");
  } else if (inline) {
    problems.push("an inline image must be a local asset; remote images are not allowed in a body.");
  } else {
    let url = null;
    try {
      url = new URL(src);
    } catch {
      problems.push("image.src is not a path or a URL.");
    }
    if (url && url.protocol !== "https:") problems.push("image.src must use https.");
    if (url && url.hostname !== ASSET_HOST) problems.push(`image.src must be served from ${ASSET_HOST}.`);
    if (url && !IMAGE_EXTENSION.test(url.pathname)) problems.push("image.src must be a .webp, .avif, .jpg or .png file.");
  }

  if (!isString(image?.alt)) problems.push("image.alt must describe the picture.");
  // Dimensions are not decoration: without them the page reflows as each
  // picture loads, which on a long article moves the line somebody is reading.
  if (!Number.isInteger(image?.width) || image.width < 1) problems.push("image.width must be a whole number of pixels.");
  if (!Number.isInteger(image?.height) || image.height < 1) problems.push("image.height must be a whole number of pixels.");

  return problems;
}

/** The one place that decides whether a `src` may be rendered at all. */
export function isRenderableImageSrc(src, slug) {
  return imageProblems({ src, alt: "x", width: 1, height: 1 }, slug).length === 0;
}

/**
 * Walk the parsed body. Returns the structural facts the rules care about,
 * rather than guessing at them with patterns over the raw text.
 */
export function inspectMarkdown(markdown) {
  const tree = fromMarkdown(String(markdown || ""));
  const found = { h1: 0, html: [], images: [], links: [], textLength: 0 };

  const walk = (node) => {
    if (!node || typeof node !== "object") return;
    if (node.type === "heading" && node.depth === 1) found.h1 += 1;
    if (node.type === "html") found.html.push(node.value);
    if (node.type === "image") found.images.push({ url: node.url, alt: node.alt });
    if (node.type === "definition" && node.url) found.links.push(node.url);
    if (node.type === "link") found.links.push(node.url);
    if (node.type === "text") found.textLength += node.value.length;
    for (const child of node.children || []) walk(child);
  };

  walk(tree);
  return found;
}

const UNSAFE_HTML = [
  { pattern: /<\s*script/i, reason: "a <script> tag" },
  { pattern: /<\s*iframe/i, reason: "an <iframe> tag" },
  { pattern: /<\s*(?:style|object|embed|form|link|meta|base|svg|math)\b/i, reason: "a raw HTML tag" },
  { pattern: /\son[a-z]+\s*=/i, reason: "an inline event handler" },
];

/** A URL a reader may be sent to, or an image may be loaded from. */
function unsafeUrl(value) {
  const url = String(value || "").trim();
  if (/^(?:#|\/|\.\/|\.\.\/)/.test(url)) return null;
  if (/^https:\/\//i.test(url)) return null;
  if (/^mailto:/i.test(url)) return null;
  if (/^https?:\/\//i.test(url)) return `"${url}" must use https.`;
  return `"${url}" is not an allowed link target.`;
}

/**
 * Every problem with a record, as sentences. An empty array means it may be
 * stored; `isPublishable` decides separately whether it may be read.
 */
export function validateArticle(record, { today = todayUtc() } = {}) {
  const problems = [];
  const fail = (message) => problems.push(message);

  if (!record || typeof record !== "object") return ["The record is not an object."];

  const slug = String(record.slug || "");
  if (!SLUG.test(slug)) fail("slug must be lower-case words joined by single hyphens.");
  if (slug.length > 80) fail("slug must be at most 80 characters.");
  if (!STATUSES.includes(record.status)) fail(`status must be one of: ${STATUSES.join(", ")}.`);
  if (!CATEGORIES.includes(record.category)) fail(`category must be one of: ${CATEGORIES.join(", ")}.`);

  if (!isString(record.title) || record.title.length > 110) fail("title must be present and at most 110 characters.");
  if (!isString(record.description) || record.description.length < 50 || record.description.length > 200) {
    fail("description must be between 50 and 200 characters.");
  }
  if (!isString(record.author)) fail("author must be present.");

  // Metadata goes into a <title>, a <meta content>, an og: property and the
  // JSON-LD. A control character or a line break in any of them is a record
  // that was imported wrongly, and the serializer should not have to cope.
  for (const field of ["title", "description", "author"]) {
    // eslint-disable-next-line no-control-regex
    if (typeof record[field] === "string" && /[\u0000-\u001f\u007f-\u009f]/.test(record[field])) {
      fail(`${field} must not contain control characters or line breaks.`);
    }
  }

  if (!isCalendarDate(record.publishedOn)) fail("publishedOn must be a real YYYY-MM-DD date.");
  if (record.updatedOn !== undefined && !isCalendarDate(record.updatedOn)) fail("updatedOn must be a real YYYY-MM-DD date.");
  // Only once it is live. `updatedOn` says when the text last changed, and for
  // an article scheduled for next month a revision made today is genuinely
  // earlier than its publication date. On a published record the same ordering
  // would mean "revised before it existed", which is the error worth catching.
  if (
    record.status === "published" &&
    isCalendarDate(record.publishedOn) &&
    isCalendarDate(record.updatedOn) &&
    record.updatedOn < record.publishedOn
  ) {
    fail("updatedOn cannot be before publishedOn.");
  }

  if (!Number.isInteger(record.revision) || record.revision < 1) fail("revision must be a whole number from 1 up.");

  if (!isString(record.body) || record.body.length < 400) fail("body must be at least 400 characters of Markdown.");
  if (isString(record.body)) {
    const found = inspectMarkdown(record.body);

    // One H1 belongs to the page, rendered from `title`. A body that declares
    // its own would give the page two — in ATX or in Setext form, which is why
    // this counts parsed headings rather than matching a '# ' prefix.
    if (found.h1 > 0) fail("body must not contain a top-level heading; the title is the page's only H1.");

    for (const html of found.html) {
      for (const { pattern, reason } of UNSAFE_HTML) {
        if (pattern.test(html)) fail(`body contains ${reason}, which is not allowed.`);
      }
      if (!UNSAFE_HTML.some(({ pattern }) => pattern.test(html))) fail("body contains raw HTML, which is not allowed.");
    }

    for (const image of found.images) {
      for (const problem of imageProblems({ src: image.url, alt: image.alt, width: 1, height: 1 }, slug, { inline: true })) {
        fail(`body image ${problem}`);
      }
    }

    for (const link of found.links) {
      const problem = unsafeUrl(link);
      if (problem) fail(`body link ${problem}`);
    }
  }

  problems.push(...sourceProblems(record, { today }));
  problems.push(...claimProblems(record));
  problems.push(...approvalProblems(record, { today }));

  if (record.image !== undefined) {
    for (const problem of imageProblems(record.image, slug)) fail(problem);
  }

  if (record.related !== undefined) {
    if (!Array.isArray(record.related)) fail("related must be a list of slugs.");
    else if (record.related.some((entry) => !SLUG.test(String(entry)))) fail("every related entry must be a slug.");
    else if (record.related.includes(slug)) fail("related must not include the article's own slug.");
  }

  return problems;
}

/**
 * A source is a page that can be checked, not an organisation that exists.
 * Linking a charity's homepage and calling it a reference is how unsupported
 * writing passes review: the reader cannot tell which page said what, so nobody
 * looks. Each source names its publisher and the date it was read, because
 * guidance pages change under their URLs.
 */
function sourceProblems(record, { today }) {
  const problems = [];
  if (!Array.isArray(record.sources) || record.sources.length < 1) return ["sources must list at least one reference."];

  record.sources.forEach((source, index) => {
    const at = `sources[${index}]`;
    if (!isString(source?.name)) problems.push(`${at} needs a name.`);
    if (!isString(source?.publisher)) problems.push(`${at} needs the publisher that stands behind it.`);
    if (!isCalendarDate(source?.retrievedOn)) problems.push(`${at}.retrievedOn must be a real YYYY-MM-DD date.`);
    else if (source.retrievedOn > today) problems.push(`${at}.retrievedOn is in the future.`);

    let url = null;
    try {
      url = new URL(String(source?.url || ""));
    } catch {
      problems.push(`${at}.url must be an absolute https URL.`);
    }
    if (url) {
      if (url.protocol !== "https:") problems.push(`${at}.url must use https.`);
      // The evidence page, not the front door. A bare origin proves nothing.
      if (url.pathname === "/" || url.pathname === "") problems.push(`${at}.url must link the page that carries the evidence, not the site's homepage.`);
      // Campaign parameters on a citation are tracking dragged in from wherever
      // the URL was copied. They are not part of the evidence.
      for (const key of url.searchParams.keys()) {
        if (/^utm_|^gclid$|^fbclid$/i.test(key)) problems.push(`${at}.url carries a tracking parameter (${key}); cite the clean URL.`);
      }
    }
  });

  return problems;
}

/**
 * Claims that need evidence must each name the source that carries it.
 *
 * Health and safety writing is where a confident sentence does damage, so a
 * record in review carries its load-bearing claims explicitly and each one
 * points at a source URL the record actually lists. A claim with no evidence is
 * the broad unsupported statement this rule exists to stop.
 */
function claimProblems(record) {
  const problems = [];
  if (record.claims === undefined) return problems;
  if (!Array.isArray(record.claims)) return ["claims must be a list."];

  const urls = new Set((Array.isArray(record.sources) ? record.sources : []).map((source) => String(source?.url || "")));
  record.claims.forEach((claim, index) => {
    if (!isString(claim?.claim)) problems.push(`claims[${index}] needs the claim it is making.`);
    if (!isString(claim?.sourceUrl)) problems.push(`claims[${index}] needs the source URL that supports it.`);
    else if (!urls.has(claim.sourceUrl)) problems.push(`claims[${index}].sourceUrl is not one of the record's sources.`);
  });

  return problems;
}

/**
 * An approval belongs to one revision of one article.
 *
 * The field that matters is `approval.contentHash`: the hash of the content as
 * it stood when the reviewer read it. An edit changes the hash, so yesterday's
 * sign-off stops covering today's text, which is the whole point. See
 * `contentHash()` in `./hash.js` for what is hashed.
 */
function approvalProblems(record, { today }) {
  const problems = [];
  const needsApproval = record.status === "approved" || record.status === "published";
  if (!record.approval) {
    if (needsApproval) problems.push(`a ${record.status} record needs an approval recorded against its revision.`);
    return problems;
  }

  const approval = record.approval;
  if (!isString(approval.contentHash)) problems.push("approval.contentHash must record the content it signed off.");
  if (!isString(approval.reviewerName)) problems.push("approval.reviewerName must name the reviewer.");
  if (!REVIEWER_CREDENTIALS.includes(approval.reviewerCredential)) {
    problems.push(`approval.reviewerCredential must be one of: ${REVIEWER_CREDENTIALS.join(", ")}.`);
  }
  if (!isString(approval.reviewerAffiliation)) problems.push("approval.reviewerAffiliation must say where the reviewer practises.");
  // Consenting to review is not consenting to a public byline, so the credit
  // is opt-in and absent from the reader's copy unless it is true.
  if (approval.creditPublicly !== undefined && typeof approval.creditPublicly !== "boolean") {
    problems.push("approval.creditPublicly must be true or false.");
  }
  if (!isCalendarDate(approval.reviewedOn)) problems.push("approval.reviewedOn must be a real YYYY-MM-DD date.");
  else if (approval.reviewedOn > today) problems.push("approval.reviewedOn is in the future.");
  if (!Number.isInteger(approval.revision) || approval.revision !== record.revision) {
    problems.push("approval.revision must match the record's current revision.");
  }

  return problems;
}

/**
 * May a reader see it?
 *
 * Published, valid, approved for *this* revision, and not dated in the future.
 * A record whose `publishedOn` has not arrived is scheduled, not live: the
 * earlier rules would have served it the moment it was saved, which is how an
 * embargoed piece goes out early.
 */
export function isPublishable(record, { today = todayUtc(), contentHash = null } = {}) {
  if (!READABLE_STATUSES.includes(record?.status)) return false;
  if (validateArticle(record, { today }).length > 0) return false;
  if (record.publishedOn > today) return false;
  if (contentHash && record.approval?.contentHash !== contentHash) return false;
  return true;
}

/**
 * The reader's own check on a public row.
 *
 * A public row is a projection: it deliberately carries no `revision` and no
 * `approval`, because neither is a reader's business. So `validateArticle`,
 * which requires both on a published record, is the wrong gate here. These are
 * the rules that still matter once the text is in front of somebody — the body
 * is safe, the links go somewhere allowed, the images belong to this article,
 * the sources are real pages, and the date has arrived.
 */
export function publicArticleProblems(record, { today = todayUtc() } = {}) {
  if (!record || typeof record !== "object") return ["The record is not an object."];
  const editorial = new Set(["revision must be a whole number from 1 up."]);
  return validateArticle({ ...record, revision: 1, status: "draft" }, { today })
    .filter((problem) => !editorial.has(problem))
    .concat(record.publishedOn > today ? ["publishedOn has not arrived yet."] : []);
}

/** May this public row be served? */
export function isReadable(record, { today = todayUtc() } = {}) {
  return publicArticleProblems(record, { today }).length === 0;
}

/** Is the recorded approval still the approval of the text as it stands now? */
export function approvalCoversContent(record, hash) {
  return Boolean(record?.approval?.contentHash) && record.approval.contentHash === hash;
}

/**
 * Validate a whole batch the way an import has to: every row judged, nothing
 * committed on a partial failure, and a repeated slug reported rather than
 * silently overwriting the first one.
 */
export function validateBatch(records, options = {}) {
  const rows = Array.isArray(records) ? records : [];
  const seen = new Map();
  const errors = [];

  rows.forEach((record, index) => {
    const problems = validateArticle(record, options);
    const slug = String(record?.slug || "");
    if (slug && seen.has(slug)) problems.push(`slug "${slug}" is already used by row ${seen.get(slug) + 1}.`);
    else if (slug) seen.set(slug, index);
    if (problems.length) errors.push({ row: index + 1, slug: slug || null, problems });
  });

  return { ok: errors.length === 0, accepted: errors.length ? [] : rows, errors };
}
