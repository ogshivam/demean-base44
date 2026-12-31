// The comparison pages publish factual claims about other companies' products.
// These tests guard the rules that keep that honest, and the two places the
// data can quietly drift from the pages built on it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { COMPARED, COMPETITORS, DEMEAN, DIMENSIONS, STATUS, competitorBySlug } from "../src/lib/compare/competitors.js";

const everyProduct = [DEMEAN, ...COMPETITORS];
const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");

test("every product carries an official source and a date it was read", () => {
  for (const product of everyProduct) {
    assert.match(product.url, /^https:\/\//, product.slug);
    assert.match(product.lastVerified, /^\d{4}-\d{2}-\d{2}$/, product.slug);
    assert.ok(product.summary && product.summary.length > 40, `${product.slug} needs a summary`);
  }
});

test("a product whose own page could not be read publishes no feature claims", () => {
  // Absence of research is not a finding about the product. The brief's rule:
  // mark it as needing verification and leave the claims out.
  for (const product of COMPETITORS) {
    if (product.needsVerification) {
      assert.equal(product.values, undefined, `${product.slug} must not carry values`);
      assert.equal(product.compare, false, `${product.slug} must not get a head-to-head page`);
    } else {
      assert.ok(product.values, `${product.slug} needs values or the needsVerification flag`);
    }
  }
  assert.ok(COMPETITORS.some((product) => product.needsVerification), "the two unread listings are still recorded");
});

test("every compared product answers every dimension with a known status", () => {
  for (const product of everyProduct.filter((entry) => entry.values)) {
    for (const dimension of DIMENSIONS) {
      const value = product.values[dimension.key];
      assert.ok(value, `${product.slug} is missing ${dimension.key}`);
      assert.ok(Object.hasOwn(STATUS, value.status), `${product.slug}.${dimension.key} has status "${value.status}"`);
      assert.ok(value.note && value.note.length > 10, `${product.slug}.${dimension.key} needs a note`);
    }
  }
});

test("only a maker's own statement can become “Not offered”", () => {
  // "Not documented" is what silence means. A competitor marked "Not offered"
  // on a dimension is a claim about them, so it stays rare and deliberate.
  const claimed = COMPETITORS.filter((product) => product.values)
    .flatMap((product) => DIMENSIONS.map((d) => [product.slug, d.key, product.values[d.key].status]))
    .filter(([, , status]) => status === "notOffered");
  for (const [slug, key] of claimed) {
    assert.equal(key, "hardware", `${slug} claims notOffered on ${key}; only a stated absence belongs there`);
  }
});

test("Demean's own row admits what has not been verified", () => {
  // The reminder and language caveats are the two things a family deciding
  // between these products is most owed, and the two easiest to quietly drop.
  assert.match(DEMEAN.values.routines.note, /not yet been confirmed/i);
  assert.match(DEMEAN.values.languages.note, /native speaker/i);
  assert.match(DEMEAN.values.platforms.note, /no native/i);
  assert.match(DEMEAN.values.privacy.note, /not yet been verified/i);
  assert.equal(DEMEAN.values.pricing.status, "available");
});

test("each head-to-head product has the sections its page renders", () => {
  for (const product of COMPARED) {
    for (const field of ["demeanFits", "otherFits", "neitherFits", "bestFor"]) {
      assert.ok(product[field] && product[field].length > 30, `${product.slug} needs ${field}`);
    }
    assert.ok(product.faqs.length >= 3 && product.faqs.length <= 5, `${product.slug} needs 3 to 5 FAQs`);
    const questions = product.faqs.map((faq) => faq.q);
    assert.equal(new Set(questions).size, questions.length, `${product.slug} repeats a question`);
    for (const faq of product.faqs) assert.ok(faq.a.length > 60, `${product.slug}: "${faq.q}" needs a real answer`);
  }
  assert.equal(COMPARED.length, 4);
});

test("every compared product has a route, and every route a product", () => {
  const files = readdirSync(new URL("../src/routes/compare/", import.meta.url)).filter((name) => name.endsWith(".jsx"));
  for (const product of COMPARED) {
    assert.ok(files.includes(`demean-vs-${product.slug}.jsx`), `no route for ${product.slug}`);
  }
  for (const file of files.filter((name) => name.startsWith("demean-vs-"))) {
    const slug = file.replace(/^demean-vs-|\.jsx$/g, "");
    assert.ok(competitorBySlug(slug)?.compare, `${file} has no compared product`);
  }
});

test("every comparison route declares its own title, description and canonical", () => {
  for (const file of readdirSync(new URL("../src/routes/compare/", import.meta.url)).filter((n) => n.endsWith(".jsx"))) {
    const source = read(`routes/compare/${file}`);
    assert.match(source, /title: "/, file);
    assert.match(source, /name: "description"/, file);
    assert.match(source, /rel: "canonical", href: "https:\/\/demean\.online\/compare/, file);
    assert.match(source, /property: "og:title"/, file);
  }
});

test("no comparison page invents a rating, a review or a medical claim", () => {
  const sources = [
    read("lib/compare/competitors.js"),
    read("components/marketing/ComparisonPage.jsx"),
    ...readdirSync(new URL("../src/routes/compare/", import.meta.url))
      .filter((n) => n.endsWith(".jsx"))
      .map((n) => read(`routes/compare/${n}`)),
  ].join("\n");
  for (const forbidden of ["AggregateRating", "aggregateRating", "ratingValue", "reviewCount", "Review\"", "FAQPage"]) {
    assert.ok(!sources.includes(forbidden), `${forbidden} must not appear`);
  }
  // Base44 emits the BreadcrumbList for these public URLs. App-authored
  // structured data would duplicate it or introduce unsupported claims.
  assert.doesNotMatch(sources, /"@type":\s*"BreadcrumbList"/);
  assert.doesNotMatch(sources, /application\/ld\+json/);
});

test("comparison pages keep the visible breadcrumb trail", () => {
  const layout = read("components/marketing/ComparisonPage.jsx");
  const breadcrumb = layout.slice(layout.indexOf("export function Breadcrumb("), layout.indexOf("function SummaryCard("));
  assert.match(breadcrumb, /name: t\("homeLabel"\), to: "\/"/);
  assert.match(breadcrumb, /name: t\("navCompare"\), to: "\/compare"/);
  assert.match(breadcrumb, /\{ name: label, to: path \}/);
  assert.match(breadcrumb, /<nav aria-label=\{t\("cmpBreadcrumb"\)\}/);
  assert.match(breadcrumb, /<ol\b[\s\S]*<li\b[\s\S]*<\/ol>/);
  assert.match(breadcrumb, /<Link to=\{step\.to\}/);
  assert.match(breadcrumb, /index === trail\.length - 1/);
  assert.match(breadcrumb, /<span aria-current="page"/);
});

test("the publisher disclosure and the source rules are on every page", () => {
  const layout = read("components/marketing/ComparisonPage.jsx");
  for (const key of ["cmpPublisherDisclosure", "cmpVendorReported", "cmpNotMedical", "cmpVerifiedOn"]) {
    assert.match(layout, new RegExp(key), key);
  }
  const english = JSON.parse(read("locales/en.json"));
  assert.match(english.cmpPublisherDisclosure, /not a neutral reviewer/i);
  assert.match(english.cmpVendorReported, /have not tested/i);
  assert.match(english.cmpAbsenceNote, /does not say/i);
});

test("the comparison hub is reachable from the public pages", () => {
  // No orphans: both the shared marketing footer and homepage footer link here.
  assert.match(read("components/marketing/MarketingShell.jsx"), /to: "\/compare", label: t\("navCompare"\)/);
  assert.match(read("routes/index.jsx"), /<footer\b[\s\S]*<Link to="\/compare"[^>]*>\{t\("navCompare"\)\}<\/Link>[\s\S]*<\/footer>/);
});
