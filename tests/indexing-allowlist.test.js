// Which document URLs may be indexed.
// Google held five pages for this site and four of them were account
// utilities: /login, /forgot-password, /reset-password and /mfa. Anonymous
// requests to private addresses returned a shell with a self-referencing
// canonical and no instruction to leave it alone.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PUBLIC_PAGES, isIndexablePath } from "../src/lib/publicPages.js";

test("the pages written to be found are indexable", () => {
  for (const page of [
    "/", "/features", "/how-it-works", "/for-families", "/privacy", "/terms",
    "/compare", "/compare/demean-vs-memotag", "/compare/demean-vs-recallcue",
    "/compare/demean-vs-lumacare", "/compare/demean-vs-ruxum",
    "/compare/free-dementia-care-apps-india",
  ]) {
    assert.equal(isIndexablePath(page), true, page);
  }
  // Pinned, so inverting the list cannot quietly drop the homepage.
  assert.deepEqual(PUBLIC_PAGES.length, 12);
});

test("every comparison route has an allowlist entry", () => {
  // The two drift silently: a new competitor page would be served, linked from
  // the hub, and stamped noindex by our own middleware.
  const dir = new URL("../src/routes/compare/", import.meta.url);
  const routes = readdirSync(dir)
    .filter((name) => name.endsWith(".jsx"))
    .map((name) => (name === "index.jsx" ? "/compare" : `/compare/${name.replace(/\.jsx$/, "")}`));
  assert.ok(routes.length >= 6, `expected the comparison routes, found ${routes.length}`);
  for (const route of routes) assert.equal(isIndexablePath(route), true, route);
});

test("account utilities and private screens are not indexable", () => {
  for (const page of [
    "/login", "/register", "/forgot-password", "/reset-password", "/mfa", "/oauth/consent", "/unsubscribe",
    "/onboarding", "/accept-invitation", "/data", "/contribute",
    "/caregiver/dashboard", "/caregiver/memories", "/caregiver/care-observations",
    "/patient/today", "/patient/home-display", "/admin", "/admin/platform",
  ]) {
    assert.equal(isIndexablePath(page), false, page);
  }
});

test("a query string never makes a private screen indexable, and never hides a public one", () => {
  // The patient's Today screen redirects to this, and it was being served to crawlers.
  assert.equal(isIndexablePath("/patient/today?call=false"), false);
  assert.equal(isIndexablePath("/caregiver/dashboard?x=1#top"), false);
  // A campaign parameter on a marketing page is still that page.
  assert.equal(isIndexablePath("/features?utm_source=google"), true);
  assert.equal(isIndexablePath("/?gclid=abc"), true);
});

test("a trailing slash is the same page", () => {
  assert.equal(isIndexablePath("/features/"), true);
  assert.equal(isIndexablePath("/"), true);
  assert.equal(isIndexablePath("/caregiver/dashboard/"), false);
});

test("an unknown or malformed path is not indexable", () => {
  for (const page of ["", null, undefined, "/nope", "/features/extra", "/FEATURES"]) {
    assert.equal(isIndexablePath(page), false, String(page));
  }
});

test("every account utility page also carries noindex in its own head", () => {
  // The header in auth-middleware.js is the reliable mechanism, but these
  // routes render server-side, so they can say it in the HTML as well. The
  // live site proved a route's robots meta survives the platform's own head
  // injection, while its title and description do not.
  for (const file of [
    "login.jsx", "register.jsx", "forgot-password.jsx", "reset-password.jsx",
    "mfa.jsx", "unsubscribe.jsx", "oauth/consent.jsx", "_authed/onboarding.jsx",
  ]) {
    const source = readFileSync(new URL(`../src/routes/${file}`, import.meta.url), "utf8");
    assert.match(source, /name: "robots", content: "noindex"/, file);
  }
});

test("no public page declares noindex", () => {
  for (const file of ["index.jsx", "features.jsx", "how-it-works.jsx", "for-families.jsx", "privacy.jsx", "terms.jsx"]) {
    const source = readFileSync(new URL(`../src/routes/${file}`, import.meta.url), "utf8");
    assert.doesNotMatch(source, /noindex/, file);
  }
});

test("the header is set from the allowlist, for documents only", () => {
  const source = readFileSync(new URL("../src/lib/auth-middleware.js", import.meta.url), "utf8");
  assert.match(source, /isIndexablePath/);
  assert.match(source, /setResponseHeader\("X-Robots-Tag", "noindex"\)/);
  assert.match(source, /accept\.includes\("text\/html"\)/);
});
