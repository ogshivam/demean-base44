# The Care Library

A public, indexable set of educational articles at `/blog`, written for families
looking after someone with dementia. It exists to be useful to a caregiver who
will never create an account; it is not a funnel.

This document covers what is built, what is deliberately absent, and the entity
schema the owner needs to create in the Base44 builder before the editorial half
can be built.

## What is built

| Piece | Path |
| --- | --- |
| Validation rules | `src/lib/library/schema.js` |
| Article registry | `src/lib/library/articles.js` |
| Reading layout and support links | `src/components/library/ArticleLayout.jsx` |
| Hub | `src/routes/blog/index.jsx` |
| Article | `src/routes/blog/$slug.jsx` |
| Article sitemap | `src/routes/api/blog-sitemap.js` |
| Tests | `tests/care-library.test.js` |

Four records ship: three published articles and one draft
(`synthetic-demo-article-do-not-publish`) that exists only so the tests can
prove a draft is unreachable. The draft is nonclinical and app-neutral; it must
never be promoted to `published`.

### Categories

`understanding-dementia`, `everyday-care`, `family-and-relationships`,
`caregiver-wellbeing`. Adding a fifth means adding it to `CATEGORIES` in
`schema.js` and a label to `CATEGORY_LABELS` in `articles.js`; nothing else
reads the list.

## The rules a record must satisfy

`validateArticle(record)` returns a list of problems and `isPublishable(record)`
returns true only for a valid record whose status is `published`. Both are pure
and import nothing, so they will run unchanged inside a Base44 server function
once the editorial entities exist.

- `slug` is lowercase, hyphenated, and unique across the batch.
- `title` is at most 110 characters; `description` is 50 to 200.
- `publishedOn` and `updatedOn` are `YYYY-MM-DD`, and `updatedOn` cannot precede
  `publishedOn`.
- `body` is at least 400 characters of Markdown and must not open with a
  top-level `#` heading — the layout renders the title as the page's only `<h1>`.
- At least one source, every source URL `https`.
- `image.src`, when present, must be a local asset under `/library/<slug>/` and
  must carry alt text. No external image fetches.
- The body must not contain `<script>`, `<iframe>`, `<style>`, `<object>`,
  `<embed>`, `<form>`, `<link>` or `<meta>` tags, inline `on…=` handlers,
  `javascript:` URLs, or `data:text/html` URLs.

`validateBatch(records)` reports problems per row with its row number and slug,
and **accepts nothing when any row fails**. A repeat import is not a silent
overwrite: a slug already used by an earlier row in the same batch is reported
as an error.

Markdown is rendered by `react-markdown` with no `rehype-raw`, so raw HTML is
inert even if a record somehow gets past validation. The validator is the first
line, not the only one.

## Indexing

`src/lib/publicPages.js` is the single source of truth for what a crawler may
index. `isIndexablePath` now returns true for the twelve fixed public pages plus
`publishedPaths()`, so a draft, an unknown slug and a private route are all
treated alike: no `X-Robots-Tag`-free response, and a 404 from the route loader.

An article page emits `Article` JSON-LD and nothing else. Base44 already injects
`WebSite`, `Organization` and `BreadcrumbList` on every public page; a second
`BreadcrumbList` is the duplicate that had to be removed from the comparison
pages in PR #10, and `tests/care-library.test.js` fails if one reappears. No
`aggregateRating`, `FAQPage` or medical schema types: we have no reviews and we
are not a medical authority.

Base44 replaces every page's `<title>`, `<meta name="description">` and
`og:title` with its own template. The head tags in `$slug.jsx` are therefore
correct but not authoritative in production — **the owner must set the title and
description for each article in the Base44 Pages table**, the same outstanding
task as the comparison pages. Route-level `robots` meta does survive.

`/api/blog-sitemap` lists `/blog` and the published articles. It is served with
`X-Robots-Tag: noindex` (a sitemap is for crawlers to read, not to index) and a
one-hour cache. It does not touch the platform's own `/sitemap.xml`, which
Base44 generates from the Pages table.

## What the reading page deliberately does not do

`LibraryShell` is not `MarketingShell`. The marketing shell loads the Google Ads
tag and renders the signup call to action; an educational article carries
neither. Tests assert the absence of both, of `dangerouslySetInnerHTML`, and of
any "sign up" / "download the app" phrasing in a published body. A published
article may mention Demean once, as its publisher; the tests fail at two.

Every article ends with `SUPPORT_RESOURCES` — Alzheimer's Society, Alzheimer's
Association, ARDSI, WHO and NIA. Top-level URLs only: deep links into those
sites were not verified and so were not used. Outbound links carry
`rel="nofollow noopener"`.

## Verified

On a local dev server, with `Accept: text/html`:

- `/blog` and the three published articles return 200 with exactly one `<h1>`
  and the body text in the served HTML.
- `/blog/synthetic-demo-article-do-not-publish` and `/blog/nope` return 404.
- An article carries `Article` JSON-LD, a canonical link, and no
  `BreadcrumbList`.
- No advertising script on an article page.
- `X-Robots-Tag: noindex` on `/caregiver/dashboard` and `/api/blog-sitemap`,
  absent on `/blog` and on an article.
- `/api/blog-sitemap` lists the hub and the three published articles only.

`npx eslint . --quiet` exits 0; `npm test` passes 452 tests; `npm run build`
exits 0.

## Not built: the editorial half

The brief's admin editor, draft/published snapshots, import, manual approval and
scheduled publication all need new Base44 records, and `AGENTS.md` forbids this
repo from creating anything under `base44/entities/` or `base44/workflows/`. The
owner has to create them in the builder. The schema below matches what
`validateArticle` already enforces, so the server functions can call it directly.

### Entity `LibraryArticle`

| Field | Type | Notes |
| --- | --- | --- |
| `slug` | string | unique; lowercase and hyphenated |
| `status` | enum | `draft`, `review`, `published`, `archived` |
| `category` | enum | the four category keys above |
| `title` | string | ≤ 110 characters |
| `description` | string | 50–200 characters |
| `author` | string | |
| `published_on` | date | |
| `updated_on` | date | optional; not before `published_on` |
| `reading_minutes` | number | optional |
| `body` | long text | Markdown |
| `sources` | json | `[{ name, url }]`, https only |
| `related` | json | array of slugs |
| `image` | json | `{ src, alt }`, `src` under `/library/<slug>/` |
| `published_snapshot` | json | the last approved copy of the fields above |
| `approved_by` | string | the member id that approved the current snapshot |
| `approved_at` | datetime | |

Read access: the public reader needs `slug`, and everything in
`published_snapshot`, for `status === "published"` only. Drafts must never be
readable by a caregiver, a patient or an anonymous visitor. Write access: the
platform admin only.

The reader should go on rendering the snapshot, not the live record, so that an
unfinished edit cannot appear on a public page. Publication is the act of
copying the record into `published_snapshot`, and it stays manual — nothing
auto-activates.

### Workflow `library-publish-scheduled`

Deferred. When it exists it should only promote a record whose
`published_on` has arrived **and** which already carries an `approved_at`. It
must not validate-and-publish in one step; validation happens at approval time,
while a human is looking at it.

## Adding an article today

Until the entities exist, add a record to `ARTICLES` in
`src/lib/library/articles.js` and run `npm test`. `registryProblems()` returns
the validation failures for the whole registry and the suite asserts it is
empty, so a malformed record cannot merge. Set the title and description in the
Base44 Pages table after the deploy is published.
