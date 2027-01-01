// The Care Library's publication rules. A draft, an unknown slug, an unsafe
// body and a half-filled record must each be unreachable, and the reader side
// must not depend on anybody remembering to check.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import {
  ALL_ARTICLES,
  SUPPORT_RESOURCES,
  publishedArticle,
  publishedArticles,
  publishedCategories,
  publishedPaths,
  registryProblems,
  relatedArticles,
} from "../src/lib/library/articles.js";
import { CATEGORIES, STATUSES, isPublishable, validateArticle, validateBatch } from "../src/lib/library/schema.js";
import { indexablePaths, isIndexablePath } from "../src/lib/publicPages.js";

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
// A comment explaining why something is absent must not itself count as that
// thing being present, so the absence checks read the code with comments cut.
const readCode = (path) =>
  read(path)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .map((line) => line.replace(/(^|\s)\/\/.*$/, "$1"))
    .join("\n");
const DRAFT_SLUG = "synthetic-demo-article-do-not-publish";
const valid = () => ({
  slug: "a-valid-record",
  status: "published",
  category: "everyday-care",
  title: "A valid record",
  description: "A description long enough to satisfy the rule that a description has to say something useful.",
  author: "The Demean editorial team",
  publishedOn: "2027-01-01",
  sources: [{ name: "Somewhere official", url: "https://www.who.int/" }],
  body: "## A heading\n\n".concat("Words. ".repeat(80)),
});

test("every record in the registry is valid and its related slugs exist", () => {
  assert.deepEqual(registryProblems(), []);
  assert.ok(ALL_ARTICLES.length >= 4, "the registry should hold the published set and the synthetic draft");
});

test("a draft is not readable, not listed and not linked", () => {
  const draft = ALL_ARTICLES.find((article) => article.slug === DRAFT_SLUG);
  assert.equal(draft.status, "draft");
  assert.deepEqual(validateArticle(draft), [], "the draft is valid in every respect except its status");
  assert.equal(isPublishable(draft), false);
  assert.equal(publishedArticle(DRAFT_SLUG), null);
  assert.ok(!publishedArticles().some((article) => article.slug === DRAFT_SLUG));
  assert.ok(!publishedPaths().includes(`/blog/${DRAFT_SLUG}`));
  for (const group of publishedCategories()) {
    assert.ok(!group.articles.some((article) => article.slug === DRAFT_SLUG), group.key);
  }
  for (const article of publishedArticles()) {
    assert.ok(!relatedArticles(article).some((entry) => entry.slug === DRAFT_SLUG), article.slug);
  }
});

test("an unknown slug is indistinguishable from a draft", () => {
  assert.equal(publishedArticle("nothing-by-this-name"), null);
  assert.equal(publishedArticle(""), null);
  assert.equal(publishedArticle(undefined), null);
});

test("an invalid payload is refused, field by field", () => {
  assert.deepEqual(validateArticle(valid()), []);
  const cases = [
    [{ slug: "Not A Slug" }, /slug must be/],
    [{ status: "live" }, /status must be/],
    [{ category: "anything" }, /category must be/],
    [{ title: "" }, /title must be/],
    [{ description: "too short" }, /description must be/],
    [{ publishedOn: "01-01-2027" }, /publishedOn must be/],
    [{ updatedOn: "2026-01-01" }, /cannot be before/],
    [{ body: "short" }, /body must be at least/],
    [{ sources: [] }, /sources must list/],
    [{ sources: [{ name: "x", url: "http://insecure.example" }] }, /must be an https URL/],
    [{ body: `# A top level heading\n\n${"Words. ".repeat(80)}` }, /must not contain a top-level/],
    [{ image: { src: "https://elsewhere.example/a.jpg", alt: "x" } }, /vetted local asset/],
    [{ image: { src: "/library/a-post/photo.webp" } }, /image\.alt/],
  ];
  for (const [patch, expected] of cases) {
    const problems = validateArticle({ ...valid(), ...patch });
    assert.ok(problems.some((problem) => expected.test(problem)), `${JSON.stringify(patch)} → ${problems.join(" | ")}`);
  }
  assert.deepEqual(validateArticle(null), ["The record is not an object."]);
  assert.deepEqual(validateArticle("a string"), ["The record is not an object."]);
});

test("an unsafe body is refused, whatever shape the markup takes", () => {
  const unsafe = [
    '<script>alert(1)</script>',
    '<iframe src="https://elsewhere.example"></iframe>',
    '<style>body{display:none}</style>',
    '<img src=x onerror="alert(1)">',
    "[click](javascript:alert(1))",
    "[click](data:text/html;base64,PHN2Zz4=)",
    '<form action="/x"><input></form>',
    '<link rel="stylesheet" href="https://elsewhere.example/x.css">',
  ];
  for (const snippet of unsafe) {
    const problems = validateArticle({ ...valid(), body: `${snippet}\n\n${"Words. ".repeat(80)}` });
    assert.ok(problems.length > 0, snippet);
  }
});

test("a batch import reports every row and commits nothing on a partial failure", () => {
  const good = valid();
  const second = { ...valid(), slug: "another-valid-record", title: "Another valid record" };

  const clean = validateBatch([good, second]);
  assert.equal(clean.ok, true);
  assert.equal(clean.accepted.length, 2);
  assert.deepEqual(clean.errors, []);

  // One bad row rejects the batch: nothing is accepted, and the row is named.
  const partial = validateBatch([good, { ...second, description: "short" }]);
  assert.equal(partial.ok, false);
  assert.deepEqual(partial.accepted, [], "a partial failure commits nothing");
  assert.equal(partial.errors.length, 1);
  assert.equal(partial.errors[0].row, 2);
  assert.equal(partial.errors[0].slug, "another-valid-record");

  // A repeated slug is reported rather than silently overwriting the first.
  const repeat = validateBatch([good, { ...good }]);
  assert.equal(repeat.ok, false);
  assert.ok(repeat.errors[0].problems.some((problem) => /already used by row 1/.test(problem)));

  assert.equal(validateBatch(null).ok, true, "nothing to import is not an error");
});

test("only published articles are indexable, and no private route became so", () => {
  for (const path of publishedPaths()) assert.equal(isIndexablePath(path), true, path);
  for (const path of [`/blog/${DRAFT_SLUG}`, "/blog/nope", "/blog/a-day-that-makes-sense/extra"]) {
    assert.equal(isIndexablePath(path), false, path);
  }
  // A query string cannot turn an unpublished path into an indexable one.
  assert.equal(isIndexablePath(`/blog/${DRAFT_SLUG}?preview=1`), false);
  assert.equal(isIndexablePath("/blog?page=2"), true);
  for (const path of ["/caregiver/dashboard", "/admin/platform", "/login", "/onboarding", "/data"]) {
    assert.equal(isIndexablePath(path), false, path);
  }
  // The twelve fixed routes are still there, exactly once each.
  const fixed = indexablePaths().filter((path) => !path.startsWith("/blog"));
  assert.equal(fixed.length, 12);
  assert.equal(new Set(fixed).size, 12);
});

test("an unknown slug answers 404 rather than rendering", () => {
  const source = read("routes/blog/$slug.jsx");
  assert.match(source, /notFound\(\)/);
  assert.match(source, /if \(!article\) throw notFound\(\)/);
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
});

test("the reading layout carries no advertising tag and no signup funnel", () => {
  const layout = readCode("components/library/ArticleLayout.jsx");
  assert.ok(!layout.includes("loadGoogleAds"), "no advertising tag on an article");
  assert.ok(!layout.includes("MarketingShell"), "the marketing shell brings both");
  assert.ok(!layout.includes("navigateToLogin"), "no signup funnel");
  assert.ok(!/getStarted|startACareSpaceToday/.test(layout), "no call to create an account");
  // What it does carry: who published it, and that it is not medical advice.
  assert.match(layout, /libPublisherNote/);
  assert.match(layout, /libNotMedical/);
  // Raw HTML stays inert: react-markdown without rehype-raw.
  assert.ok(!layout.includes("rehype-raw"), "raw HTML must not be enabled");
  assert.ok(!layout.includes("dangerouslySetInnerHTML"), "nothing is injected as HTML");
});

test("the hub and the articles are reachable, and the library links out", () => {
  assert.match(read("components/marketing/MarketingShell.jsx"), /to: "\/blog", label: t\("navResources"\)/);
  assert.match(read("routes/index.jsx"), /<Link to="\/blog"/);
  assert.ok(SUPPORT_RESOURCES.length >= 4);
  for (const resource of SUPPORT_RESOURCES) {
    assert.match(resource.url, /^https:\/\//, resource.name);
    assert.ok(!resource.url.includes("demean.online"), "support must point somewhere that is not us");
  }
});

test("the blog sitemap lists published articles only, and never the platform's own file", () => {
  const source = read("routes/api/blog-sitemap.js");
  assert.match(source, /publishedArticles/);
  assert.ok(!source.includes('"/sitemap.xml"'), "the platform's sitemap is left alone");
  assert.match(source, /X-Robots-Tag/);
  assert.match(source, /application\/xml/);
  // Every value that reaches the XML is escaped.
  assert.match(source, /escapeXml\(entry\.loc\)/);
});

test("the schema's own vocabulary is what the registry uses", () => {
  for (const article of ALL_ARTICLES) {
    assert.ok(STATUSES.includes(article.status), article.slug);
    assert.ok(CATEGORIES.includes(article.category), article.slug);
  }
  const files = readdirSync(new URL("../src/routes/blog/", import.meta.url));
  assert.deepEqual(files.sort(), ["$slug.jsx", "index.jsx"]);
});

test("no article is an advertisement for the app", () => {
  // Education first: Demean is the publisher, not the subject. A published
  // article may mention it, but not repeatedly and never as the point.
  for (const article of publishedArticles()) {
    const mentions = (article.body.match(/Demean/g) || []).length;
    assert.ok(mentions <= 1, `${article.slug} mentions Demean ${mentions} times in its body`);
    assert.ok(!/sign up|create an account|download the app|try demean/i.test(article.body), article.slug);
  }
});

test("the reader side has no write surface and reaches no private data", () => {
  // Until the owner creates the editorial entities, the library is a static
  // registry: there is nothing to mutate, authenticated or not, and no role
  // check to get wrong. These assertions fail the moment that changes, which
  // is when the cross-role and unauthenticated-mutation cases become real.
  const files = [
    "lib/library/schema.js",
    "lib/library/articles.js",
    "components/library/ArticleLayout.jsx",
    "routes/blog/index.jsx",
    "routes/blog/$slug.jsx",
    "routes/api/blog-sitemap.js",
  ];
  for (const file of files) {
    const source = readCode(file);
    for (const forbidden of ["createServerFn", "db.", "secrets.get", "authMiddleware", "useCareSpace", "membership"]) {
      assert.ok(!source.includes(forbidden), `${file} must not reference ${forbidden}`);
    }
  }
  // The registry is import-free apart from its own schema, so no reader route
  // can drag a server module into the public bundle.
  const imports = readCode("lib/library/articles.js").match(/^import .*$/gm) || [];
  assert.deepEqual(imports.map((line) => line.match(/"(.*)"/)[1]), ["./schema.js"]);
  assert.deepEqual(readCode("lib/library/schema.js").match(/^import .*$/gm), null);
});
