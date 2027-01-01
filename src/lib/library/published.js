/**
 * The published snapshot: the only library content that may reach a browser.
 *
 * Everything in this array has been approved by a named reviewer against the
 * exact text below and may be read by anybody. Nothing else lives here — no
 * draft, no in-review piece, no withdrawn article — because this module is
 * imported by route components and therefore ships in the client bundle.
 * Unreviewed writing sits in `content/library/drafts/`, which nothing under
 * `src/` imports, and `tests/care-library-bundle.test.js` fails if a draft
 * phrase appears in `dist/client`.
 *
 * It is empty, and that is the current, correct state. The three finished
 * articles are health and safety material; they are waiting for a qualified
 * reviewer, and a reviewer is never invented to unblock a release. An empty
 * library renders an honest "in review" hub and is not indexable.
 *
 * Once `LibraryArticle` exists in the app, a published record is the entity's
 * `published_snapshot` and this array becomes the fallback for an article that
 * is baked into the build rather than read at request time. The reader does not
 * change either way: it asks `publishedArticles()` and gets approved text.
 */
export const PUBLISHED_ARTICLES = [];
