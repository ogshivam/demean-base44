// The Care Library's publication rules. Unreviewed writing, an unknown slug, an
// unsafe body, an invented reviewer and a half-filled record must each be
// unreachable, and the reader must not depend on anybody remembering to check.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { CATEGORY_LABELS, SUPPORT_RESOURCES } from "../src/lib/library/articles.js";
import {
  ASSET_HOST,
  CATEGORIES,
  REVIEWER_CREDENTIALS,
  STATUSES,
  approvalCoversContent,
  imageProblems,
  inspectMarkdown,
  isCalendarDate,
  isPublishable,
  isReadable,
  isRenderableImageSrc,
  publicArticleProblems,
  validateArticle,
  validateBatch,
} from "../src/lib/library/schema.js";
import { canonicalContent, contentHash } from "../src/lib/library/hash.js";
import { safeJsonLd } from "../src/lib/library/jsonld.js";
import { PUBLIC_FIELDS, leakedFields, publicArticleFrom, publishedRowFrom } from "../src/lib/library/dto.js";
import { indexablePaths, isIndexablePath } from "../src/lib/publicPages.js";
import draft from "./fixtures/library/synthetic-demo-article.js";

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
// A comment explaining why something is absent must not itself count as that
// thing being present, so the absence checks read the code with comments cut.
const readCode = (path) =>
  read(path)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .map((line) => line.replace(/(^|\s)\/\/.*$/, "$1"))
    .join("\n");

const TODAY = "2027-06-01";
const options = { today: TODAY };

const reviewer = {
  reviewerName: "A named reviewer",
  reviewerCredential: "geriatrician",
  reviewerAffiliation: "A named hospital",
  reviewedOn: "2027-05-01",
  revision: 1,
  contentHash: "hash-of-the-content",
};

const valid = (patch = {}) => ({
  slug: "a-valid-record",
  status: "draft",
  category: "everyday-care",
  title: "A valid record",
  description: "A description long enough to satisfy the rule that a description has to say something useful.",
  author: "The Demean editorial team",
  revision: 1,
  publishedOn: "2027-05-10",
  sources: [
    {
      name: "The page carrying the evidence",
      url: "https://www.nhs.uk/conditions/confusion/",
      publisher: "NHS",
      retrievedOn: "2027-05-01",
    },
  ],
  body: "## A heading\n\n".concat("Words about the subject. ".repeat(40)),
  ...patch,
});

// ---------------------------------------------------------------- the snapshot

test("no article text is in the repository's source at all", () => {
  // The reader reads `LibraryPublishedArticle`. There is no committed snapshot
  // any more, so there is no published article body in a client bundle either —
  // and no stale copy to fall back to when a withdrawal has just happened.
  assert.ok(!readdirSync(new URL("../src/lib/library/", import.meta.url)).includes("published.js"));
  const reader = readCode("lib/library/articles.js");
  assert.ok(!reader.includes("PUBLISHED_ARTICLES"));
  assert.ok(!/publishedArticles|publishedPaths|registryProblems/.test(reader));
});

test("the three finished articles are in review, not published, and ship no reviewer", async () => {
  // They are health and safety material. A qualified reviewer has not read
  // them, and one is never invented to unblock a release, so `in_review` is the
  // correct state and an empty library is the correct consequence.
  const files = readdirSync(new URL("../content/library/drafts/", import.meta.url));
  assert.equal(files.length, 3);
  for (const file of files) {
    const record = (await import(new URL(`../content/library/drafts/${file}`, import.meta.url))).default;
    assert.deepEqual(validateArticle(record, options), [], file);
    assert.equal(record.status, "in_review", file);
    assert.equal(record.approval, undefined, `${file} must not carry an approval`);
    assert.equal(isPublishable(record, options), false, file);
    assert.ok(Array.isArray(record.claims) && record.claims.length >= 1, `${file} must carry its load-bearing claims`);
    assert.equal(record.revision, 2, `${file} is the source-checked revision`);
    assert.equal(record.author, "The Demean editorial team", `${file} must not name an author who did not write it`);
    // The review's instruction, enforced: no sign-off is stamped on any of them.
    assert.equal(record.approval, undefined, file);
  }
});

test("an empty library offers a crawler nothing, and no rule pre-authorises /blog", () => {
  // The hub and every article are `noindex` by default; a published article
  // lifts it for its own URL from its loader. So nothing is indexable until a
  // record exists, and there is no `/blog/*` rule to get wrong.
  assert.equal(isIndexablePath("/blog"), false);
  assert.equal(isIndexablePath("/blog/anything"), false);
  assert.ok(!indexablePaths().some((path) => path.startsWith("/blog")));
  assert.ok(!readCode("lib/publicPages.js").includes("/blog"));
  for (const file of ["routes/blog/index.jsx", "routes/blog/$slug.jsx"]) {
    assert.match(readCode(file), /getLibrary(Page|ArticlePublic)\(/, file);
  }
  assert.match(readCode("lib/fns/library-read.js"), /setResponseHeader\("X-Robots-Tag", "all"\)/);
});

test("the reader's payload is a whitelist, and a leak is an error rather than a leak", () => {
  const record = valid({ status: "published", updatedOn: TODAY, readingMinutes: 6, approval: { ...reviewer, creditPublicly: true } });
  const row = publishedRowFrom(record, { contentHash: "a".repeat(64) });
  const article = publicArticleFrom({ ...row, id: "row-1", created_date: "2027-05-10T00:00:00Z" });

  assert.deepEqual(leakedFields(article), [], "no approval, no ids, no hashes, no revision");
  for (const key of Object.keys(article)) {
    assert.ok([...PUBLIC_FIELDS, "status"].includes(key), `${key} is not a public field`);
  }
  assert.deepEqual(article.reviewerCredit, { name: reviewer.reviewerName, credential: reviewer.reviewerCredential, reviewedOn: reviewer.reviewedOn });

  // Consent is opt-in: without it the reader's copy carries no credit at all.
  const unnamed = publicArticleFrom(publishedRowFrom({ ...record, approval: { ...reviewer, creditPublicly: false } }, { contentHash: "b".repeat(64) }));
  assert.equal(unnamed.reviewerCredit, undefined);

  // And the detector itself works, or the assertions above prove nothing.
  assert.deepEqual(leakedFields({ article: { approval: { notes: "x" } } }), ["payload.article.approval", "payload.article.approval.notes"]);
  assert.deepEqual(leakedFields({ rows: [{ id: "1" }] }), ["payload.rows[0].id"]);
});

test("a public row is judged by the reader's rules, not the editor's", () => {
  // A projection carries no revision and no approval; requiring them here
  // would make every published article unreadable.
  const row = publicArticleFrom(publishedRowFrom(valid({ status: "published", approval: { ...reviewer } }), { contentHash: "c".repeat(64) }));
  assert.deepEqual(publicArticleProblems(row, options), []);
  assert.equal(isReadable(row, options), true);

  // What it still refuses.
  assert.equal(isReadable({ ...row, publishedOn: "2027-12-01" }, options), false, "not yet its date");
  assert.equal(isReadable({ ...row, body: `<script>alert(1)</script>\n\n${row.body}` }, options), false, "unsafe body");
  assert.equal(isReadable({ ...row, image: { src: "https://elsewhere.example/x.png", alt: "x", width: 1, height: 1 } }, options), false, "remote image");
  assert.equal(isReadable({ ...row, sources: [{ name: "x", url: "https://www.nhs.uk/", publisher: "NHS", retrievedOn: "2027-05-01" }] }, options), false, "homepage source");
  assert.equal(isReadable(null, options), false);
});

// -------------------------------------------------------------- unpublished

test("a draft is not readable, not listed and not linked", () => {
  assert.deepEqual(validateArticle(draft, options), [], "the fixture is valid in every respect except its status");
  assert.equal(isPublishable(draft, options), false);
  assert.equal(isIndexablePath(`/blog/${draft.slug}`), false);
  assert.equal(isIndexablePath(`/blog/${draft.slug}?preview=1`), false);
});

test("every unreadable status is unreadable", () => {
  for (const status of STATUSES) {
    const record = valid({ status, approval: { ...reviewer } });
    const expected = status === "published";
    assert.equal(isPublishable(record, options), expected, status);
  }
  // Withdrawn is its own state, distinct from never-written.
  assert.ok(STATUSES.includes("unpublished"));
  assert.equal(isPublishable(valid({ status: "unpublished", approval: { ...reviewer } }), options), false);
});

test("a scheduled article may have been edited before its publication date", () => {
  // Written today, going live next month. `updatedOn` is when the text last
  // changed, so it legitimately precedes `publishedOn` until the day it is live.
  assert.deepEqual(validateArticle(valid({ publishedOn: "2027-09-09", updatedOn: TODAY }), options), []);
});

test("a record scheduled for a future date is not published yet", () => {
  const approved = valid({ status: "published", publishedOn: "2027-09-09", approval: { ...reviewer } });
  assert.deepEqual(validateArticle(approved, options), []);
  assert.equal(isPublishable(approved, options), false, "its date has not arrived");
  assert.equal(isPublishable(approved, { today: "2027-09-09" }), true, "on the day, it is live");
});

// ------------------------------------------------------------------ the rules

test("an invalid payload is refused, field by field", () => {
  assert.deepEqual(validateArticle(valid(), options), []);
  const cases = [
    [{ slug: "Not A Slug" }, /slug must be/],
    [{ slug: "a".repeat(81) }, /at most 80 characters/],
    [{ status: "live" }, /status must be/],
    [{ category: "anything" }, /category must be/],
    [{ title: "" }, /title must be/],
    [{ description: "too short" }, /description must be/],
    [{ revision: 0 }, /revision must be/],
    [{ revision: 1.5 }, /revision must be/],
    [{ publishedOn: "01-01-2027" }, /publishedOn must be/],
    // The ordering rule applies to a live article, where an update date before
    // the publication date would mean revised before it existed.
    [{ status: "published", approval: { ...reviewer }, updatedOn: "2027-05-01" }, /cannot be before/],
    [{ body: "short" }, /body must be at least/],
    [{ sources: [] }, /sources must list/],
    [{ related: "a-slug" }, /related must be a list/],
    [{ related: ["Not A Slug"] }, /must be a slug/],
    [{ related: ["a-valid-record"] }, /own slug/],
  ];
  for (const [patch, expected] of cases) {
    const problems = validateArticle(valid(patch), options);
    assert.ok(problems.some((problem) => expected.test(problem)), `${JSON.stringify(patch)} → ${problems.join(" | ")}`);
  }
  assert.deepEqual(validateArticle(null), ["The record is not an object."]);
  assert.deepEqual(validateArticle("a string"), ["The record is not an object."]);
});

test("a date has to exist in the calendar, not merely look like one", () => {
  assert.equal(isCalendarDate("2027-02-28"), true);
  assert.equal(isCalendarDate("2028-02-29"), true, "2028 is a leap year");
  for (const bad of ["2027-02-31", "2027-02-29", "2027-13-01", "2027-00-10", "2027-04-31", "20270401", "2027-4-1", "", null]) {
    assert.equal(isCalendarDate(bad), false, String(bad));
  }
  assert.ok(validateArticle(valid({ publishedOn: "2027-02-31" }), options).some((p) => /real YYYY-MM-DD/.test(p)));
});

test("metadata that would break a head tag is refused", () => {
  for (const field of ["title", "description", "author"]) {
    const problems = validateArticle(valid({ [field]: `A value with\na line break in it, long enough to pass the length rule for a description field.` }), options);
    assert.ok(problems.some((problem) => /control characters/.test(problem)), field);
  }
});

// ------------------------------------------------------------ parsed Markdown

test("a second H1 is caught in either Markdown form", () => {
  const words = "Words about the subject. ".repeat(40);
  assert.ok(validateArticle(valid({ body: `# A top level heading\n\n${words}` }), options).some((p) => /top-level heading/.test(p)));
  // Setext. The old regular expression never saw this one.
  assert.ok(validateArticle(valid({ body: `A top level heading\n===================\n\n${words}` }), options).some((p) => /top-level heading/.test(p)));
  assert.equal(inspectMarkdown("Title\n=====\n").h1, 1);
  assert.equal(inspectMarkdown("## Not the title\n").h1, 0);
});

test("an unsafe body is refused, whatever shape the markup takes", () => {
  const words = "Words about the subject. ".repeat(40);
  const unsafe = [
    "<script>alert(1)</script>",
    '<iframe src="https://elsewhere.example"></iframe>',
    "<style>body{display:none}</style>",
    '<img src=x onerror="alert(1)">',
    '<svg onload="alert(1)"></svg>',
    '<base href="https://elsewhere.example/">',
    '<form action="/x"><input></form>',
    '<link rel="stylesheet" href="https://elsewhere.example/x.css">',
    "[click](javascript:alert(1))",
    "[click](data:text/html;base64,PHN2Zz4=)",
    "[click](http://insecure.example)",
    "[ref][a]\n\n[a]: javascript:alert(1)",
    "![a picture](https://elsewhere.example/tracker.gif)",
    "![a picture](/library/some-other-article/photo.webp)",
  ];
  for (const snippet of unsafe) {
    assert.ok(validateArticle(valid({ body: `${snippet}\n\n${words}` }), options).length > 0, snippet);
  }
});

test("a fenced code block is text, not markup", () => {
  // The old pattern-matching validator rejected this. It is a paragraph about
  // a script tag, which is a thing an article about the web might contain.
  const body = "Here is some markup, quoted:\n\n```html\n<script>alert(1)</script>\n```\n\n".concat("Words about the subject. ".repeat(40));
  assert.deepEqual(validateArticle(valid({ body }), options), []);
});

// ------------------------------------------------------------------- images

test("an image must belong to this article and carry its dimensions", () => {
  const image = { src: "/library/a-valid-record/hero.webp", alt: "A described picture", width: 1600, height: 900 };
  assert.deepEqual(imageProblems(image, "a-valid-record"), []);
  assert.deepEqual(validateArticle(valid({ image }), options), []);

  const cases = [
    [{ src: "/library/another-article/hero.webp" }, /under \/library\/a-valid-record\//],
    [{ src: "/library/a-valid-record/../../etc/passwd.webp" }, /\/library\/a-valid-record\/|traversal/],
    [{ src: "/library/a-valid-record/hero.gif" }, /\.webp, \.avif, \.jpg or \.png/],
    [{ src: "https://elsewhere.example/hero.webp" }, new RegExp(ASSET_HOST)],
    [{ src: `http://${ASSET_HOST}/hero.webp` }, /must use https/],
    [{ src: "not a url at all" }, /not a path or a URL/],
    [{ alt: "" }, /image\.alt/],
    [{ width: undefined }, /image\.width/],
    [{ height: 0 }, /image\.height/],
  ];
  for (const [patch, expected] of cases) {
    const problems = imageProblems({ ...image, ...patch }, "a-valid-record");
    assert.ok(problems.some((problem) => expected.test(problem)), `${JSON.stringify(patch)} → ${problems.join(" | ")}`);
  }

  // The approved storage host is the one remote source a hero may come from.
  assert.deepEqual(imageProblems({ ...image, src: `https://${ASSET_HOST}/library/a-valid-record/hero.webp` }, "a-valid-record"), []);
});

test("the renderer decides for itself what it will load", () => {
  assert.equal(isRenderableImageSrc("/library/a-post/hero.webp", "a-post"), true);
  for (const src of ["/library/other-post/hero.webp", "https://elsewhere.example/x.png", "javascript:alert(1)", "", "/library/a-post/x.svg"]) {
    assert.equal(isRenderableImageSrc(src, "a-post"), false, src);
  }
  // Both render paths check, not just the validator.
  assert.match(readCode("components/library/ArticleLayout.jsx"), /isRenderableImageSrc\(String\(src \|\| ""\), slug\)/);
  assert.match(readCode("routes/blog/$slug.jsx"), /isRenderableImageSrc\(article\.image\.src, article\.slug\)/);
});

// ------------------------------------------------------- sources and claims

test("a source is an evidence page, with a publisher and a date", () => {
  const source = valid().sources[0];
  const cases = [
    [{ url: "https://www.nhs.uk/" }, /not the site's homepage/],
    [{ url: "https://www.nhs.uk" }, /not the site's homepage/],
    [{ url: "http://www.nhs.uk/conditions/confusion/" }, /must use https/],
    [{ url: "/conditions/confusion/" }, /absolute https URL/],
    [{ url: "https://www.nhs.uk/conditions/confusion/?utm_source=chatgpt.com" }, /tracking parameter/],
    [{ publisher: "" }, /publisher that stands behind it/],
    [{ retrievedOn: "2027-02-31" }, /retrievedOn must be a real/],
    [{ retrievedOn: "2027-12-01" }, /in the future/],
    [{ name: "" }, /needs a name/],
  ];
  for (const [patch, expected] of cases) {
    const problems = validateArticle(valid({ sources: [{ ...source, ...patch }] }), options);
    assert.ok(problems.some((problem) => expected.test(problem)), `${JSON.stringify(patch)} → ${problems.join(" | ")}`);
  }
});

test("a claim must point at a source the record actually lists", () => {
  const url = valid().sources[0].url;
  assert.deepEqual(validateArticle(valid({ claims: [{ claim: "A claim made in the body.", sourceUrl: url }] }), options), []);
  const problems = validateArticle(valid({ claims: [{ claim: "A claim made in the body.", sourceUrl: "https://elsewhere.example/page" }] }), options);
  assert.ok(problems.some((problem) => /not one of the record's sources/.test(problem)));
  assert.ok(validateArticle(valid({ claims: [{ claim: "Unsupported." }] }), options).some((p) => /needs the source URL/.test(p)));
});

// ------------------------------------------------------------------ approval

test("a published record needs a real reviewer with a real credential", () => {
  assert.ok(validateArticle(valid({ status: "published" }), options).some((p) => /needs an approval recorded/.test(p)));
  assert.ok(validateArticle(valid({ status: "approved" }), options).some((p) => /needs an approval recorded/.test(p)));

  const cases = [
    [{ reviewerName: "" }, /reviewerName must name/],
    [{ reviewerCredential: "editor" }, /reviewerCredential must be one of/],
    [{ reviewerCredential: "content-reviewer" }, /reviewerCredential must be one of/],
    [{ reviewerAffiliation: "" }, /reviewerAffiliation/],
    [{ reviewedOn: "2027-12-01" }, /in the future/],
    [{ reviewedOn: "2027-02-31" }, /real YYYY-MM-DD/],
    [{ revision: 2 }, /must match the record's current revision/],
    [{ contentHash: "" }, /contentHash must record/],
  ];
  for (const [patch, expected] of cases) {
    const problems = validateArticle(valid({ status: "published", approval: { ...reviewer, ...patch } }), options);
    assert.ok(problems.some((problem) => expected.test(problem)), `${JSON.stringify(patch)} → ${problems.join(" | ")}`);
  }
  assert.ok(REVIEWER_CREDENTIALS.every((credential) => /^[a-z-]+$/.test(credential)));
  assert.ok(!REVIEWER_CREDENTIALS.includes("editor"), "an editor cannot sign off on clinical guidance");
});

test("an approval stops covering the content the moment the content changes", async () => {
  const record = valid({ status: "published" });
  const hash = await contentHash(record);
  const approved = { ...record, approval: { ...reviewer, contentHash: hash } };

  assert.equal(approvalCoversContent(approved, hash), true);
  assert.equal(isPublishable(approved, { ...options, contentHash: hash }), true);

  const edited = { ...approved, body: `${approved.body}\n\nOne more paragraph, added after the reviewer signed it off.` };
  const editedHash = await contentHash(edited);
  assert.notEqual(editedHash, hash);
  assert.equal(approvalCoversContent(edited, editedHash), false, "yesterday's sign-off does not cover today's text");
  assert.equal(isPublishable(edited, { ...options, contentHash: editedHash }), false);
});

test("the hash covers what a reader sees and nothing else", async () => {
  const record = valid();
  const base = await contentHash(record);
  // Key order is not content.
  assert.equal(await contentHash({ body: record.body, ...record }), base);
  // Editorial state is not content: approving a record must not change the hash
  // its approval is being recorded against.
  assert.equal(await contentHash({ ...record, status: "published", revision: 9, publishedOn: "2027-12-12" }), base);
  for (const patch of [{ title: "Another title" }, { body: `${record.body}.` }, { description: `${record.description}.` }]) {
    assert.notEqual(await contentHash({ ...record, ...patch }), base, JSON.stringify(Object.keys(patch)));
  }
  assert.match(canonicalContent(record), /^\[/);
  assert.match(base, /^[0-9a-f]{64}$/);
});

// ------------------------------------------------------------------ batches

test("a batch import reports every row and commits nothing on a partial failure", () => {
  const good = valid();
  const second = valid({ slug: "another-valid-record", title: "Another valid record" });

  const clean = validateBatch([good, second], options);
  assert.equal(clean.ok, true);
  assert.equal(clean.accepted.length, 2);
  assert.deepEqual(clean.errors, []);

  const partial = validateBatch([good, { ...second, description: "short" }], options);
  assert.equal(partial.ok, false);
  assert.deepEqual(partial.accepted, [], "a partial failure commits nothing");
  assert.equal(partial.errors.length, 1);
  assert.equal(partial.errors[0].row, 2);
  assert.equal(partial.errors[0].slug, "another-valid-record");

  const repeat = validateBatch([good, { ...good }], options);
  assert.equal(repeat.ok, false);
  assert.ok(repeat.errors[0].problems.some((problem) => /already used by row 1/.test(problem)));

  assert.equal(validateBatch(null).ok, true, "nothing to import is not an error");
});

// ------------------------------------------------------------- the rendering

test("JSON-LD cannot close its own script tag", () => {
  const payload = { headline: '</script><script>alert(1)</script>', note: "a & b", sep: "\u2028" };
  const serialized = safeJsonLd(payload);
  assert.ok(!serialized.includes("<"), serialized);
  assert.ok(!serialized.includes(">"));
  assert.ok(!serialized.includes("&"));
  assert.ok(!serialized.includes("\u2028"));
  // Still the same object to a crawler.
  assert.deepEqual(JSON.parse(serialized), payload);
  assert.match(readCode("routes/blog/$slug.jsx"), /children: safeJsonLd\(/);
  assert.ok(!readCode("routes/blog/$slug.jsx").includes("JSON.stringify"), "the raw serializer must not come back");
});

test("articles carry Article data only, never a second breadcrumb", () => {
  const source = readCode("routes/blog/$slug.jsx");
  assert.match(source, /"@type": "Article"/);
  // The platform emits WebSite, Organization and BreadcrumbList on every public
  // page; a second BreadcrumbList is the duplicate removed from the comparison
  // pages in PR #10 and must not come back here.
  assert.ok(!source.includes("BreadcrumbList"));
  for (const forbidden of ["aggregateRating", "ratingValue", "reviewCount", "FAQPage", "MedicalWebPage", "HealthTopicContent"]) {
    assert.ok(!source.includes(forbidden), forbidden);
  }
  assert.match(source, /rel: "canonical", href: url/);
  assert.match(source, /name: "description", content: article\.description/);
  assert.match(source, /og:image/);
});

test("the reading layout carries no advertising tag and no signup funnel", () => {
  const layout = readCode("components/library/ArticleLayout.jsx");
  assert.ok(!layout.includes("loadGoogleAds"), "no advertising tag on an article");
  assert.ok(!layout.includes("MarketingShell"), "the marketing shell brings both");
  assert.ok(!layout.includes("navigateToLogin"), "no signup funnel");
  assert.ok(!/getStarted|startACareSpaceToday/.test(layout), "no call to create an account");
  assert.match(layout, /libPublisherNote/);
  assert.match(layout, /libNotMedical/);
  assert.ok(!layout.includes("rehype-raw"), "raw HTML must not be enabled");
  assert.ok(!layout.includes("dangerouslySetInnerHTML"), "nothing is injected as HTML");
});

test("an unknown slug, a draft and a withdrawn article are one case: 404", () => {
  const source = readCode("routes/blog/$slug.jsx");
  assert.match(source, /if \(!found\) throw notFound\(\)/);
  // The loader has nothing to fall back to, which is what makes the 404 honest.
  assert.ok(!source.includes("publishedArticle"), "no committed copy is consulted");
  assert.match(source, /getLibraryArticlePublic\(\{ data: \{ slug: params\.slug \} \}\)/);
});

test("the hub and the articles are reachable, and the library links out", () => {
  assert.match(readCode("components/marketing/MarketingShell.jsx"), /to: "\/blog", label: t\("navResources"\)/);
  assert.match(readCode("routes/index.jsx"), /<Link to="\/blog"/);
  assert.ok(SUPPORT_RESOURCES.length >= 5);
  for (const resource of SUPPORT_RESOURCES) {
    assert.match(resource.url, /^https:\/\//, resource.name);
    assert.ok(!resource.url.includes("demean.online"), "support must point somewhere that is not us");
    assert.ok(resource.note.length > 10, resource.name);
  }
  assert.equal(Object.keys(CATEGORY_LABELS).length, CATEGORIES.length);
  for (const category of CATEGORIES) assert.ok(CATEGORY_LABELS[category], category);
});

test("no private route became indexable", () => {
  for (const path of ["/caregiver/dashboard", "/admin/platform", "/login", "/onboarding", "/data", "/blog", "/blog/anything"]) {
    assert.equal(isIndexablePath(path), false, path);
  }
  for (const path of ["/", "/features", "/compare"]) assert.equal(isIndexablePath(path), true, path);
  const fixed = indexablePaths().filter((path) => !path.startsWith("/blog"));
  assert.equal(fixed.length, 12);
  assert.equal(new Set(fixed).size, 12);
});

test("the blog sitemap lists published articles only, and never the platform's own file", () => {
  const source = readCode("routes/api/blog-sitemap.js");
  assert.match(source, /readPublishedPaths/);
  assert.ok(!source.includes("asServiceRole"), "a public route has no business holding the service role");
  assert.match(source, /status: 503/, "it fails closed rather than serving a stale list");
  assert.ok(!source.includes('"/sitemap.xml"'), "the platform's sitemap is left alone");
  assert.match(source, /X-Robots-Tag/);
  assert.match(source, /application\/xml/);
  assert.match(source, /escapeXml\(entry\.loc\)/);
});

test("the schema's own vocabulary is what the content uses", () => {
  assert.deepEqual(readdirSync(new URL("../src/routes/blog/", import.meta.url)).sort(), ["$slug.jsx", "index.jsx"]);
  assert.ok(STATUSES.includes(draft.status));
  assert.ok(CATEGORIES.includes(draft.category));
});

test("no article claims more certainty than its sources carry", async () => {
  // The editorial review of 1 January 2027 found revision 1 asserting that a
  // repeated question is "usually about a feeling", that sequence matters more
  // than the clock, that carers experience grief and resentment, and that an
  // afternoon a fortnight beats a week off. None of those is in a source. These
  // are the phrasings that were removed; none of them comes back.
  const removed = [
    /usually about a feeling/i,
    /is usually the sequence, not the minute/i,
    /Carers report grief/i,
    /does more than a week off in a year/i,
    /the most common pattern carers describe/i,
    /most families find a pattern quickly/i,
    /most countries have more support/i,
  ];
  for (const file of readdirSync(new URL("../content/library/drafts/", import.meta.url))) {
    const record = (await import(new URL(`../content/library/drafts/${file}`, import.meta.url))).default;
    for (const pattern of removed) assert.doesNotMatch(record.body, pattern, `${file} re-states an unsupported claim`);
    // And every claim still points at a source the record lists.
    const urls = new Set(record.sources.map((source) => source.url));
    for (const claim of record.claims) assert.ok(urls.has(claim.sourceUrl), `${file}: ${claim.sourceUrl}`);
  }
});

test("no article is an advertisement for the app", async () => {
  // Education first: Demean is the publisher, not the subject. This covers the
  // drafts too, because the rule is about the writing, not about its status.
  const records = [];
  for (const file of readdirSync(new URL("../content/library/drafts/", import.meta.url))) {
    records.push((await import(new URL(`../content/library/drafts/${file}`, import.meta.url))).default);
  }
  assert.equal(records.length, 3);
  for (const article of records) {
    const mentions = (article.body.match(/Demean/g) || []).length;
    assert.ok(mentions <= 1, `${article.slug} mentions Demean ${mentions} times in its body`);
    assert.ok(!/sign up|create an account|download the app|try demean/i.test(article.body), article.slug);
  }
});

test("health material distinguishes urgent sudden confusion from a routine appointment", async () => {
  for (const file of readdirSync(new URL("../content/library/drafts/", import.meta.url))) {
    const record = (await import(new URL(`../content/library/drafts/${file}`, import.meta.url))).default;
    // Both branches, named as such, under a heading of the article's own
    // choosing: an article that says only "ask a doctor" leaves a reader with
    // delirium waiting for an appointment.
    assert.match(record.body, /^## (?:When|Know when).*(?:medical help|professional attention|more than a break)/m, `${file} needs a when-to-get-help section`);
    assert.match(record.body, /\*\*(?:Immediately|Now, today)\.\*\*/, `${file} must name the urgent case`);
    assert.match(record.body, /\*\*(?:At an appointment|At a routine appointment|Soon, as a patient of your own)\.\*\*/, `${file} must name the routine case`);
    // India's emergency number, which the editorial review asked for by name.
    assert.match(record.body, /call 112/, `${file} must carry the Indian emergency number`);
  }
});
