# The Care Library

A public set of educational articles at `/blog`, written for families looking
after someone with dementia. It exists to be useful to a caregiver who will
never create an account. It is not a funnel: no advertising tag, no signup call
to action, and no article whose subject is the app.

## Correction to the earlier version of this document

An earlier version said entities and workflows cannot be created from this
repository and cited `AGENTS.md`. **`AGENTS.md` says no such thing, and half of
the claim was wrong.** What the Base44 CLI actually supports, checked against
`base44 --help` on version 0.3.16:

| Resource | CLI | Consequence |
| --- | --- | --- |
| Entities | `base44 entities push`; `base44 deploy` "deploys all project resources (entities, functions, actors, agents, connectors, and site)" | Committed in `base44/entities/` and deployed from here |
| Workflows | `base44 workflows list` / `runs` — **inspect only** | Created in the builder; the files in `base44/workflows/` were downloaded, not pushed |

So the three entities below are in this repository and deploy with the app. The
scheduled workflow is the only piece that genuinely needs the builder.

## Current state: nothing is published, on purpose

`src/lib/library/published.js` holds an empty array. Three finished articles sit
in `content/library/drafts/` with status `in_review`.

They are health and safety material. The schema will not let a record reach
`approved` or `published` without an approval naming a reviewer, their
professional registration and where they practise — and no qualified reviewer
has read these. A reviewer is not invented to unblock a release, so the library
is empty, `/blog` renders an honest "waiting on review" notice, and it is not
indexable.

## Where content lives, and why that matters

| Directory | Holds | Reachable from a browser |
| --- | --- | --- |
| `src/lib/library/published.js` | approved, published snapshots | yes — it is in the client bundle |
| `content/library/drafts/` | finished writing awaiting review | no — nothing under `src/` imports it |
| `tests/fixtures/library/` | one synthetic record that must never publish | no — tests only |

This split is the whole defence. A draft cannot leak through a bundle, the
server-rendered HTML, the hydration payload, a sitemap or an API response if no
module graph reaches it. `tests/care-library-bundle.test.js` proves it twice:
it greps every file under `src/` for an import of those directories, and it
greps the built `dist/client` and `dist/server` for a phrase unique to each
draft. A 404 at an article's URL was the only thing the earlier version tested,
and a 404 says nothing about what is in the bundle.

## The rules a record must satisfy

`validateArticle(record, { today })` returns a list of problems;
`isPublishable(record, { today, contentHash })` decides whether a reader may see
it. Both are synchronous and import only a Markdown parser, so the same code
validates a fixture, a batch import and an entity row.

**Structure.** `slug` lowercase-hyphenated and at most 80 characters; `title` at
most 110; `description` 50–200; `revision` a whole number from 1; `body` at
least 400 characters; at most six `related` slugs, none of them its own.

**Dates.** Real calendar dates, not four-two-two digits — `2027-02-31` is
refused. `retrievedOn` and `reviewedOn` may not be in the future. `publishedOn`
in the future means scheduled, and `isPublishable` refuses it until the day
arrives. `updatedOn` may precede `publishedOn` on an unpublished record, because
a piece scheduled for next month was genuinely edited today; on a published
record that ordering would mean revised before it existed, and is refused.

**Body, parsed rather than pattern-matched.** `mdast-util-from-markdown` walks
the tree. A top-level heading is caught in ATX (`# Title`) *and* Setext
(`Title` over `====`) form — the old `/^#\s/m` never saw the second. Raw HTML of
any kind is refused. A `<script>` inside a fenced code block is now correctly
*allowed*, because it is a paragraph about markup, which the old validator
rejected. Link targets must be `https:`, `mailto:`, a fragment or a local path;
`javascript:`, `data:text/html` and plain `http:` are refused, reference-style
definitions included.

**Images.** An image must belong to *this* article — `/library/<this-slug>/…` —
or come from `assets.demean.online` over https. The old pattern accepted
`/library/<any-slug>/`, so one article could point into another's directory.
Remote inline images in a body are refused outright: a third-party host sees the
reader's IP address and can swap the picture after review, and neither belongs
on a page somebody opened to read about their mother. `.webp`, `.avif`, `.jpg`
and `.png` only — no SVG, which is a document. Alt text and pixel dimensions are
required; without dimensions the page reflows as each picture loads and moves
the line somebody is reading. `isRenderableImageSrc` runs the same check again
at render time, in both the hero and the Markdown renderer, because a validator
is something that ran earlier, not something that runs instead.

**Sources.** Each one names its publisher and the date it was read, and links
the page carrying the evidence. A bare origin is refused: citing a charity's
homepage is how unsupported writing passes review, because a reader cannot tell
which page said what and so nobody checks. Tracking parameters (`utm_*`,
`gclid`, `fbclid`) are refused — they are not part of the evidence. The brief's
repetition URL arrived with `?utm_source=chatgpt.com` and its clean form is what
is cited; the brief's everyday-care URL was a 404 and the current path has
`/health/` in it.

**Claims.** A record may list its load-bearing claims, and each must point at a
source URL the record actually lists. This is how a broad unsupported sentence
gets caught before a reviewer has to catch it.

**Reviewer.** `approval` names the reviewer, one of seven clinical or social-work
registrations, where they practise, and the date. `editor` is deliberately not
among the registrations.

**Metadata.** `title`, `description` and `author` may not contain control
characters or line breaks. They go into a `<title>`, a `<meta content>`, an
`og:` property and JSON-LD, and a serializer should not have to cope.

### The approval is bound to the bytes, not to a number

`src/lib/library/hash.js` takes a SHA-256 over a canonical serialization of the
fields a reader sees. Editorial state is deliberately excluded, so approving a
record does not change the hash the approval is being recorded against, and key
order does not change it either.

`approval.contentHash` is that hash at the moment the reviewer signed off.
Editing the body changes the hash, `approvalCoversContent` returns false, and
`publishArticle` refuses with a 409 saying it needs reviewing again. That is the
"an old approval must not authorize newly edited content" rule expressed as a
value rather than as a procedure somebody has to remember. The approval is not
cleared on an edit: keeping it is what lets the editor show "approved at
revision 2, edited since".

## The pipeline

`src/lib/server/library.server.js` holds the logic and takes the entity client
as an argument, so `tests/care-library-pipeline.test.js` drives the whole cycle
against an in-memory double — no Base44 credits, no real app.

| Function | What it does |
| --- | --- |
| `saveArticle` | writes the working copy, raises `revision`, recomputes `content_hash` |
| `approveRevision` | records the reviewer against the hash **read from storage**, never a hash sent by the caller |
| `publishArticle` | freezes the approved text into `published_snapshot` |
| `unpublishArticle` | empties the snapshot; keeps the work and the review history |
| `importArticles` | batch import, claimed by an idempotency key |
| `publishDue` | the scheduled pass |
| `readPublished` | published snapshots only — the one thing an anonymous visitor reaches |

**Imports.** The batch is validated as a whole first, so one bad row writes
nothing and no run is claimed. A manifest never publishes: whatever status it
claims, a row arrives as `draft`. Idempotency works at two levels — the same
`idempotencyKey` replays the first run's receipt, and a row whose content hash
already matches is recorded as `unchanged` rather than becoming a new revision.
A slug repeated inside one batch is an error, not an overwrite.

**The reader reads the snapshot, never the working copy.** Editing a published
article changes nothing a visitor sees until it is reviewed and published again.

**Withdrawal** sets `unpublished`, which is its own state, not `draft`: a
reader's 404 should not be the only record that something was once here.

## Authorization

Two layers, and neither is the route that renders a page.

1. All three entities have `rls: { read: false, create: false, update: false,
   delete: false }`, as every entity in this app does. No client — anonymous,
   caregiver, patient or care-space owner — reads or writes them directly.
2. Every editorial server function calls `requireAdmin(context.user)` before it
   touches `entities(context)`, and the pipeline test asserts that ordering per
   function. `requireAdmin` is the *platform* administrator role; a care-space
   owner does not have it.

The one exception is `listPublishedLibraryArticles`: anonymous by design, takes
no arguments at all, and returns `published_snapshot` for records whose status
is published and whose snapshot still validates today. It is named with that
reason in `tests/tenant-guard.test.js`, which otherwise requires every server
function to authenticate.

`/api/library/publish-due` uses `requireUserRoute` plus an explicit
`role !== "admin"` rejection, on the same pattern as the reminder dispatch
route. No part of the pipeline calls a model; `tests/care-library-pipeline.test.js`
greps for `gatewayModel`, `@tanstack/ai`, `integrations.Core` and `InvokeLLM`
and fails if one appears.

### Deliberately no `care_space_id`

Every other entity in this app is scoped to a care space because it holds one
family's information. These three hold published writing about dementia and
nothing about anybody's relative. That absence is what keeps the library out of
patient data, so do not add the field — and it is why the three are listed in
`NOT_CARE_SPACE_CONTENT` in `tests/data-coverage.test.js`: an erasure has
nothing to delete and an export has nothing to hand back.

## Indexing

`src/lib/publicPages.js` is the single source of truth. `isIndexablePath`
returns true for the twelve fixed public pages plus `publishedPaths()`, which is
derived from published records — **there is no `/blog*` rule**. A draft, a
withdrawn article, an unknown slug and a private route therefore behave alike,
and the hub is only indexable while there is at least one article on it.

An article emits `Article` JSON-LD and nothing else. Base44 injects `WebSite`,
`Organization` and `BreadcrumbList` on every public page; the second
`BreadcrumbList` was the duplicate removed in PR #10 and a test pins it absent.
No `aggregateRating`, `FAQPage` or medical schema types: we have no reviews and
we are not a medical authority.

`safeJsonLd` escapes `<`, `>`, `&`, U+2028 and U+2029 as JSON escapes, so a
title containing `</script>` cannot close the block. The validator rejects such
a title anyway; the serializer is safe on its own because a renderer that
depends on validation having happened is one import bug away from an injection.

`hubLastModified()` is the newest publication or revision date among the
articles the hub lists — the hub changes when its set of articles changes, not
every time a linked page does.

### The two sitemaps

Checked live on 2027-01-01: `https://demean.online/sitemap.xml` lists **12
URLs** and contains no `/blog` entry, because Base44 generates it from the Pages
table and a Care Library article is not a Pages entry. `robots.txt` currently
carries one `Sitemap:` line pointing at it.

`/api/blog-sitemap` is therefore an additional file, not a replacement —
replacing the platform's would put two generators in competition, which the SEO
audit warned against. It lists published articles only, is served
`X-Robots-Tag: noindex` and `Cache-Control: public, max-age=3600`, and when
nothing is published it returns an empty but valid `<urlset>`.

To have crawlers find it, the owner adds a second line in the Base44 robots.txt
editor — the platform's own combining mechanism, since that file is owner-edited
in the dashboard:

```
Sitemap: https://demean.online/sitemap.xml
Sitemap: https://demean.online/api/blog-sitemap
```

Submitting it in Search Console as a second sitemap has the same effect and does
not need a deploy.

## Verified

`npx eslint . --quiet` exits 0. `npm test` passes **484**. `npm run build` exits
0. On a local dev server with `Accept: text/html`:

| Check | Result |
| --- | --- |
| `/blog` | 200, one `<h1>`, the waiting-on-review notice, `X-Robots-Tag: noindex` |
| the three in-review articles | 404 |
| the synthetic draft, `/blog/nope` | 404 |
| draft phrases in the hub HTML | absent (all three) |
| `/api/blog-sitemap` | 200, empty `<urlset>`, `noindex` |
| `/admin/library` | 200 shell, `noindex`; its data needs an administrator |
| `/api/library/publish-due` anonymous | no data, identical to the existing reminder workflow route |
| `dist/client`, `dist/server` | no draft phrase, no fixture slug |
| live DNS | `demean.online` → 216.24.57.1, HTTPS serving |

Not verified, and it cannot be from here: an article rendering with real
metadata after a staging publish, because nothing is approved and the entities
are not deployed. The pipeline test covers the logic; the page needs a published
record.

## What the owner has to do

1. **Deploy the entities.** `npx base44 entities push`, or `npx base44 deploy`,
   which pushes entities and the site together. This creates `LibraryArticle`,
   `LibraryRun` and `LibrarySettings` with read, create, update and delete
   closed, as committed.
2. **Publish the build in the builder.** A green deploy leaves production on the
   old bundle.
3. **Find a reviewer** with one of the seven registrations for the three
   in-review articles. Nothing publishes without one.
4. **Add the second `Sitemap:` line** to robots.txt in the dashboard, once an
   article is live.
5. **Set the title and description** of each new page in the Pages table —
   Base44 replaces whatever the route declares.
6. **Only if scheduled publication is wanted:** create the workflow described
   below, then switch it on from `/admin/library`. It ships off.

### The workflow, for the builder

The CLI cannot create one, so this is a description rather than a file. Model it
on `base44/workflows/DeliverDueReminders.jsonc`:

- trigger: scheduled, recurring, `0 6 * * *`, UTC
- one step: `invoke_server_route`, `POST /api/library/publish-due`, empty body

The route does the rest: it refuses unless `LibrarySettings.scheduled_publishing_enabled`
is true, claims one run per day by `publish:<date>` so two overlapping passes
cannot both publish, honours `daily_publish_cap`, publishes only approved
revisions whose `published_on` has arrived, records a refusal per article
instead of retrying it inside the pass, gives up after three attempts on a day
that keeps failing, and writes a `LibraryRun` receipt either way.

**Test it on one batch first and read the receipt before raising the cap.** The
pass itself spends no AI credits — publishing is a copy, not a judgement — but
it does spend entity reads and writes, and this app has already hit the
140-requests-per-60-seconds read limit once.

## Known gaps

- **The reader reads the committed snapshot, not the entity.** `readPublished`
  and `listPublishedLibraryArticles` exist and are tested, but `/blog` and
  `/blog/$slug` still read `src/lib/library/published.js`. Two reasons: an
  entity read on every anonymous page view is what produced the rate-limit
  incident the app has already had, and `isIndexablePath` is called from request
  middleware where it cannot await. Switching over means giving the two routes a
  loader that calls `listPublishedLibraryArticles`, and replacing the allowlist
  entry for `/blog` paths with an `X-Robots-Tag: all` set from the loader once
  the article is found. With nothing published, the two behave identically
  today.
- **A 404 under `/blog` carries no `X-Robots-Tag`.** The middleware marks the
  document, but the `notFound()` response does not carry the header through. A
  404 is not indexable regardless; it is noted because the header is absent
  where one would expect it.
- **Image uploads go nowhere yet.** The schema accepts `assets.demean.online`
  URLs and `srcSet`, and the renderer uses both, but nothing in this repository
  uploads an asset there. A batch arriving with images needs that bucket to
  exist and the URLs to be stable before the first illustrated article.
- **No category pagination or search.** Four categories and, currently, three
  articles. Worth adding when a category passes roughly twenty.

## Adding an article today

Add a file to `content/library/drafts/` with `status: "in_review"` and run
`npm test` — the suite validates every draft, so a malformed record cannot
merge. Once the entities are deployed, paste the same fields as a JSON manifest
into `/admin/library` with a fresh idempotency key; the import validates the
batch, writes drafts, and leaves review and publication to a person.
