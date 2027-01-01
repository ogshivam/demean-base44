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

| Where | Holds | Reachable from a browser |
| --- | --- | --- |
| `LibraryPublishedArticle` (entity) | the reader's copy: a whitelisted public projection | yes, by design — that is what a reader reads |
| `LibraryArticle` (entity) | working copy, every revision, the approval block | no — `rls` closed on all four operations |
| `content/library/drafts/` | finished writing awaiting review | no — nothing under `src/` imports it |
| `tests/fixtures/library/` | one synthetic record that must never publish | no — tests only |

There is **no committed snapshot**. `src/lib/library/published.js` is gone, so
no article body — published or not — is in the repository or in a client bundle
at all, and there is no stale copy for the reader to fall back to when an
article has just been withdrawn.

`tests/care-library-bundle.test.js` proves it: it greps every file under `src/`
for an import of the draft directories or the fixtures, greps every source file
for article text, and greps the built `dist/client` and `dist/server` for a
phrase unique to each draft. A 404 at an article's URL was the only thing the
first version tested, and a 404 says nothing about what is in the bundle.

### Why two entities, and not one with a read rule

Base44's `rls` accepts a condition, so `LibraryArticle` could have been opened
for reading with `{ "status": "published" }`. That was rejected: **a row-level
rule restricts rows, not fields.** Opening the editorial entity would hand an
anonymous caller, through the entity API, the approval block, the reviewer's
name and notes, the approving administrator's id and email, and the pending body
of any published article — whatever this app's own pages choose to render.

So the editorial entity stays closed to every client, and publication copies a
whitelisted projection into `LibraryPublishedArticle`, whose `rls.read` is open
because every field in it is already public. Three consequences worth having:
the public reader needs no service role, a field added to the editorial entity
cannot become public by accident, and "fail closed" is the natural behaviour
rather than something to remember.

### The projection is a whitelist

`src/lib/library/dto.js` builds the reader's payload from a fixed field list.
Building it by *removing* fields would make every newly added editorial field
public until somebody remembered to remove that too. `leakedFields()` is the
inverse check — it walks a payload for an approval block, reviewer notes, an
approving administrator, a revision, a content hash, an import key or an entity
`id`/`created_date` — and `assertPublic()` in `src/lib/fns/library-read.js`
throws rather than serialising a payload that trips it.

The reviewer credit is **opt-in**. Consenting to review is not consenting to a
public byline, so `approval.creditPublicly` has to be true before the reader's
copy carries a name at all; otherwise the reviewer is recorded only on the
editorial record.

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
| `readPublishedPage` | one page of the hub, newest first |
| `readPublishedOne` | one article plus its published siblings, as summaries |
| `readPublishedPaths` | every published URL, for the sitemap |

**Claims are not read-then-create.** Checking for an existing key and creating
one if there is none is two operations with a gap, and two callers can both pass
the check. `claimRun` always creates its row and then looks at every row
carrying the key: oldest wins, ties broken on id, and a caller that did not win
writes nothing. It is not a transaction — two simultaneous claims can leave an
abandoned `claimed` row — but the failure is a spare receipt, not a double
publication. Tested with `Promise.all`, for both the import and the scheduled
pass.

**Concurrent edits.** `saveArticle` takes an `expectedHash`: a caller that
loaded revision 3 sends the hash it loaded, and a save against a hash the store
has moved past is refused with a 409 rather than overwriting work the caller
never saw. An import omits it, because an import is not editing somebody's open
form.

**Concurrent approvals.** `approveRevision` hashes the record *as stored*, never
a hash from the request body, so a caller cannot sign text it has not read. An
edit made while a review is in flight leaves the signature where it was and the
publish step refuses — it does not retroactively cover the new body.

**Editing a published article.** The reader's row is untouched by a save, so an
article does not vanish from the site because somebody started editing it, and
the pending paragraph is in no payload a reader receives.

**Imports.** The batch is validated as a whole first, so one bad row writes
nothing and no run is claimed. A manifest never publishes: whatever status it
claims, a row arrives as `draft`. Idempotency works at two levels — the same
`idempotencyKey` replays the first run's receipt, and a row whose content hash
already matches is recorded as `unchanged` rather than becoming a new revision.
A slug repeated inside one batch is an error, not an overwrite.

**The reader reads the public row, never the working copy.** Editing a published
article changes nothing a visitor sees until it is reviewed and published again.

**Reads are bounded and cached.** One `filter` capped at 200 rows, held for 60
seconds per isolate, and invalidated immediately on publish or unpublish in the
isolate that did it. Other isolates catch up within the minute; that is the
ceiling and it is why the window is a minute rather than an hour. The hub pages
at twelve, clamped — an out-of-range page number is clamped rather than erroring,
and the page size cannot be talked above 24.

**It fails closed.** A failed entity read throws. The article route answers 500,
never 404, because a transient failure must not look to a crawler like a
withdrawal; the sitemap answers 503 with no XML rather than a list that might
still name a withdrawn article.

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

There is no exception. An anonymous reader endpoint was written and then
removed: every function in `src/lib/fns/library.js` reaches the entity client
through `asServiceRole`, and `AGENTS.md` is explicit that `asServiceRole` is
never used "in a handler an anonymous caller reaches". Exempting it in
`tests/tenant-guard.test.js` would have been the one change on this branch that
weakened a control rather than added one. The reader reads the committed
snapshot instead, and the endpoint comes back with the switchover below, paired
with caching.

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

`src/lib/publicPages.js` lists the **twelve fixed public pages and nothing
else**. There is no `/blog` rule of any kind, because which articles are
published is a question for the database and `isIndexablePath` runs in request
middleware for every HTML response in the app, where it must not query anything.

So every `/blog/…` address is `noindex` by default — the hub, an article, a
withdrawn article, a 404 — and a published article lifts it **for its own URL**
by setting `X-Robots-Tag: all` from its loader, after the record has been found
and verified. Exactly the published URLs are indexable, nothing is
pre-authorised, and an empty hub stays `noindex` because the header is only set
when there is at least one article. The mechanism was verified on a dev server
before anything was built on it: a server function called from an SSR loader
does override the middleware's header on the document response.

Page two of the hub carries its own canonical (`/blog?page=2`), not page one's.

An article emits `Article` JSON-LD and nothing else. Base44 injects `WebSite`,
`Organization` and `BreadcrumbList` on every public page; the second
`BreadcrumbList` was the duplicate removed in PR #10 and a test pins it absent.
No `aggregateRating`, `FAQPage` or medical schema types: we have no reviews and
we are not a medical authority.

`safeJsonLd` escapes `<`, `>`, `&`, U+2028 and U+2029 as JSON escapes, so a
title containing `</script>` cannot close the block. The validator rejects such
a title anyway; the serializer is safe on its own because a renderer that
depends on validation having happened is one import bug away from an injection.

The hub has **no `lastmod`** in the sitemap, deliberately. The hub's own content
is the set of articles it lists and their summaries; the newest article's date is
not that, because a body edit would move the hub's `lastmod` though nothing on
the hub changed. `lastmod` is optional, and a crawler is better served by its
absence than by a date that means something else. An article carries its own,
which is accurate.

### The two sitemaps

Checked live on 2027-01-01: `https://demean.online/sitemap.xml` lists **12
URLs** and contains no `/blog` entry, because Base44 generates it from the Pages
table and a Care Library article is not a Pages entry. `robots.txt` currently
carries one `Sitemap:` line pointing at it.

`/api/blog-sitemap` is therefore an additional file, not a replacement —
replacing the platform's would put two generators in competition, which the SEO
audit warned against. **The platform's file is untouched.** Ours reads the same
`LibraryPublishedArticle` table the pages read, so an article appears here
exactly when it is readable and disappears when it is withdrawn. It is served
`X-Robots-Tag: noindex` and `Cache-Control: public, max-age=300` — five minutes,
not an hour, so a withdrawal is not cached at the edge — and when nothing is
published it returns an empty but valid `<urlset>`.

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

A published article was also verified, by temporarily placing one approved
record in the snapshot, building, and then reverting it: the article served 200
with one `<h1>`, `Article` JSON-LD, no `BreadcrumbList`, the correct canonical,
its urgent-versus-routine block and its NHS source link; the hub and the article
served **no** `X-Robots-Tag` while `/blog/nope` stayed 404; and the sitemap
listed the hub without a `lastmod` and the article with one. The same run
confirmed the middleware fix: a warm `/features` answered in 16 ms with an
article in the snapshot, where validating inside `isIndexablePath` would have
parsed that article's Markdown on every HTML response in the app.

Still not verified, and it cannot be from here: the same page after a real
staging publish, because nothing is approved and the entities are not deployed.

**The `claims` arrays are source-checked but not all source-read.** Revision 2
of all three articles was written against the evidence audit of 1 January 2027,
which removed every claim the sources do not carry. `docs/CARE_LIBRARY_REVIEW.md`
records what changed, which URLs were read in full, which only resolve, and which
proposed citations were dropped for failing verification. A reviewer still has to
read each claim against its page — including two Indian government services whose
pages render in the browser, so their phone numbers could not be confirmed
server-side.

## Actual deployed behaviour, 1 January 2027

`npx base44 entities push` has been run. The app now has 47 entity schemas, and
the four library ones are deployed exactly as committed:

| Entity | `rls` as deployed |
| --- | --- |
| `LibraryArticle` | `{ create: false, read: false, update: false, delete: false }` |
| `LibraryPublishedArticle` | `{ create: false, read: true, update: false, delete: false }` |
| `LibraryRun` | all four false |
| `LibrarySettings` | all four false |

**The anonymous read works, and needs no service role.** Against the deployed
(and empty) table, through the visitor's own client:

| Check | Result |
| --- | --- |
| `/blog` | 200, one `<h1>`, `X-Robots-Tag: noindex` — correct for an empty hub |
| `/blog/nope` | 404 |
| `/blog?page=3` | 200, clamped to the only page |
| `/api/blog-sitemap` | 200, empty but valid `<urlset>` |
| draft text, approval fields, reviewer names, hashes in the HTML | none |

That settles the question the two-entity split was built on: `rls.read: true` on
a table of public-only fields is enough, so `asServiceRole` is not needed
anywhere in the reader.

### The one thing the local dev server cannot show

A request to `localhost` carries no `Base44-App-Id` header — the dev proxy only
adds the platform headers to `/api/apps` paths — and `context.getBase44()`
refuses without it:

```
Base44-App-Id header is required, but is was not found on the request
```

So on a bare `curl http://localhost:5173/blog` the reader throws and the page
answers 500. Supply the header and every check above passes. Production injects
those headers on requests it proxies to the worker, which is how every existing
server function already works — **but no anonymous, non-`/api` page in this app
has ever called `getBase44()` before**, so that this holds for an ordinary page
view is an inference, not a measurement.

It is the first thing to check after publishing: if `/blog` answers 500 in
production, the header is not injected on page requests and the reader needs a
different client. Failing loudly is deliberate — a hub that quietly rendered
empty would leave the library dark with nobody noticing.

### Not verified: a published article rendering

No article has been published, so the article page, its canonical, its `Article`
JSON-LD, its `X-Robots-Tag: all` and its sitemap entry have not been seen
end to end against the entities. The pieces have each been verified separately —
the header override on a dev server before any of this was built, and the full
article rendering earlier against a temporarily committed snapshot — but not
together on this data path.

Closing that gap needs one synthetic row in `LibraryPublishedArticle`, which is a
write to the production app's records.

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

- **Publishing through `/admin/library` does not yet put an article on the
  site.** This is the brief's "publish → sitemap" step, and it is **not met**.
  The reader, `/api/blog-sitemap` and `isIndexablePath` all read
  `src/lib/library/published.js`; `publishArticle` writes
  `LibraryArticle.published_snapshot`. Nothing joins the two, so approving and
  publishing a record changes the admin screen and nothing a visitor or a
  crawler sees. It is stated as a gap rather than closed because the obvious
  closures are each worse: an entity read per anonymous page view is what caused
  this app's rate-limit incident, `isIndexablePath` runs in request middleware
  where it cannot await, and a sitemap listing an article that `isIndexablePath`
  still marks `noindex` sends a crawler two contradictory signals.

  The work to close it: give `/blog` and `/blog/$slug` a loader that calls a
  reinstated (authenticated-or-cached) published-snapshot read, have the sitemap
  route await the same, and replace the `/blog` allowlist entries with an
  `X-Robots-Tag: all` set from the article loader once the record is found. With
  nothing published the snapshot and the entity agree, so the two behave
  identically today.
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
