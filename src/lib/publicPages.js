/**
 * Which document URLs belong in a search engine's index.
 *
 * An allowlist, never a denylist. The app has six pages written to be found by
 * someone looking for help with dementia care; every other address is an
 * account utility (signing in, recovering a password, an OAuth consent screen)
 * or a private screen inside a care space. Both kinds were being indexed: four
 * of the five pages Google held were account utilities, and anonymous requests
 * to private addresses returned a shell with a self-referencing canonical and
 * nothing telling the crawler to leave it alone.
 *
 * A denylist would quietly index each new private route. This way a new route
 * is excluded until somebody adds it here on purpose.
 *
 * Being out of the index is not what keeps a private screen private: that is
 * the sign-in gate and the server's own access checks. This only stops empty
 * shells and account pages from appearing in results.
 *
 * One import, relative so the tests can load this file directly: the Care
 * Library's published articles are the one set of public URLs that is not a
 * fixed list, and only a *published* article may be indexed. Deriving them from
 * the same registry the pages and the sitemap read is what keeps a draft from
 * ever being indexable.
 */
import { publishedPaths } from "./library/articles.js";

/** The fixed pages meant to be found. Exact paths only — no prefixes. */
export const PUBLIC_PAGES = [
  "/",
  "/features",
  "/how-it-works",
  "/for-families",
  "/privacy",
  "/terms",
  // The comparison pages. Written to be found by somebody searching for a
  // dementia care app or for an alternative to one, so leaving them out of
  // this list would have our own middleware stamp noindex on the pages that
  // exist to be indexed. A test keeps this in step with src/routes/compare/.
  "/compare",
  "/compare/demean-vs-memotag",
  "/compare/demean-vs-recallcue",
  "/compare/demean-vs-lumacare",
  "/compare/demean-vs-ruxum",
  "/compare/free-dementia-care-apps-india",
];

/**
 * True when this path may be indexed.
 *
 * A trailing slash is the same page. A query string never changes the answer,
 * so `/patient/today?call=false` is excluded with `/patient/today`, and a
 * marketing page with a campaign parameter stays indexable.
 */
export function isIndexablePath(pathname) {
  const path = String(pathname || "").split("?")[0].split("#")[0];
  // Nothing recognisable is treated as not indexable, never as the homepage:
  // the question is only ever asked about a real request, and the safe answer
  // to one that cannot be read is to keep it out.
  if (!path.startsWith("/")) return false;
  const trimmed = path.length > 1 ? path.replace(/\/+$/, "") || "/" : path;
  // A blog path is indexable only while the article behind it is published, so
  // unpublishing one removes it from the index as well as from the site, and an
  // unknown slug — which answers 404 — is never indexable.
  return PUBLIC_PAGES.includes(trimmed) || publishedPaths().includes(trimmed);
}

/** Every indexable URL, for the sitemap and for the tests. */
export function indexablePaths() {
  return [...PUBLIC_PAGES, ...publishedPaths()];
}
