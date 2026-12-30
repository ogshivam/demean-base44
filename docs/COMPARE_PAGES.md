# Comparison pages

Six public pages for people searching for a dementia care app, or for an alternative to one
they have found. Built 31 December 2026.

| URL | Title served from the route |
|---|---|
| `/compare` | Compare dementia care apps — Demean and the alternatives |
| `/compare/demean-vs-memotag` | Demean vs MemoTag: a free dementia care app compared |
| `/compare/demean-vs-recallcue` | Demean vs RecallCue: a free dementia care app compared |
| `/compare/demean-vs-lumacare` | Demean vs LumaCare: a free dementia care app compared |
| `/compare/demean-vs-ruxum` | Demean vs Ruxum: a free dementia care app compared |
| `/compare/free-dementia-care-apps-india` | Free dementia care apps for families in India — what each one is for |

## How a claim gets onto a page

`src/lib/compare/competitors.js` is the registry: slug, name, official URL, the date it was
read, and one `{ status, note }` per dimension. Nothing that renders a page holds a fact.

Three rules, each with a test behind it in `tests/compare-registry.test.js`:

1. Every value comes from the product's own website or store listing on its `lastVerified`
   date. Vendor-reported, never tested by us.
2. **"Not documented" means their page does not say.** It is never a claim the product lacks
   the thing. Only `notOffered` says a product does not do something, and only where the maker
   states it themselves — a test restricts it to the hardware row.
3. A product whose own page could not be read carries `needsVerification`, no `values` at all,
   and gets no head-to-head page. A test enforces all three.

### What was read, and what was not

| Product | Source | Result |
|---|---|---|
| MemoTag | `memotag.io` | Read. Price and languages not stated on the page. |
| RecallCue | `recallcue.com` | Read, including pricing tiers. |
| LumaCare | `lumacareapp.com/dementia` | Read, including pricing tiers. |
| Ruxum | `ruxum.in/families` | Read. No app price shown. |
| Luma Life | `lumalife.de/en/product/` | Read, including pricing tiers. Roundup only. |
| DementiaBuddy | App Store listing | Read. Roundup only. |
| DONApp | Google Play listing | **Not read** — the listing body did not load. No feature claims published. |
| Anvayaa Dementia Care | Google Play listing | **Not read** — same. No feature claims published. |

Re-reading the two Play listings, by hand or with a tool that renders them, is the one piece
of outstanding verification. Until then those two entries carry only a name and a link.

## Demean's own column

It admits what has not been proven, and a test asserts each admission is still there:

- reminders arriving as phone notifications are implemented but **not yet confirmed on real
  devices**;
- the Hindi and Marathi wording has **not been read by a native speaker**;
- there is **no native iOS or Android app**;
- the care-space **export download has not been verified end to end**.

A family choosing between these products is owed that more than we are owed a tidy column.

## Language

Page chrome goes through `t()` as everywhere else. The factual content — product summaries,
per-dimension notes, the per-page FAQs — stays in English in the registry, deliberately. These
are statements about other companies' products taken from English-language pages, and an
unreviewed machine translation would risk misstating somebody else's product in Hindi or
Marathi. Translating them is a job for a native speaker working from the same sources.

The seven chrome strings carrying a `{slot}` are in all three locales, because the locale
tests require placeholder parity; the rest fall back to English per key, as other caregiver
screens do.

## Technical

- Server-rendered. Verified on a local dev server: all six return HTTP 200 with the comparison
  body in the HTML — twelve `<th scope="row">` rows on each head-to-head page, not a shell.
- One `<h1>` each, unique title and description, self-canonical and `og:url` declared per
  route, and a `BreadcrumbList` JSON-LD restating the breadcrumb the page already shows.
  Nothing else: no ratings, no reviews, no `FAQPage`, no credentials. A test forbids those
  strings appearing.
- The FAQs are visible text in a `<dl>`, for readers first.
- One real `<table>` per head-to-head page, with row headers and a caption, inside a container
  that scrolls sideways on a narrow phone — not a second stacked copy of the same facts.
- Readers and crawlers receive the same HTML. Nothing is hidden and nothing is written for a
  machine.
- Competitor links carry `rel="nofollow noopener"`.
- All six are in `PUBLIC_PAGES` (`src/lib/publicPages.js`). Without that our own middleware
  would stamp `X-Robots-Tag: noindex` on the pages that exist to be indexed; a test asserts
  every route under `src/routes/compare/` has an allowlist entry, so the two cannot drift.
  Verified locally: `/compare` and the five pages return no robots header, while
  `/caregiver/dashboard` still returns `noindex`.
- No orphans. The footer on every marketing page links to `/compare`; the hub links to all
  six; each head-to-head page links back to the hub, to the other three and to the roundup.
- **No analytics was added.** These pages render inside `MarketingShell`, which already loads
  the advertising tag on public pages, so a page view is already counted. The brief forbids
  adding a tracker solely for this feature, and the right way to satisfy that is to add none.
  No comparison slug, and nothing about a care space, is sent anywhere.

## What the owner must do, because code cannot

The platform replaces every page's `<title>` and `<meta name="description">` with its own
template, and generates `sitemap.xml`, `robots.txt` and `llms.txt`. See `docs/SEO_INDEXING.md`.

Done on 31 December 2026, and confirmed live: `sitemap.xml` holds twelve URLs — the six public
pages and the six comparison pages — with `/register` gone and no account utilities. `llms.txt`
lists the same twelve. `/compare/demean-vs-memotag` returns HTTP 200 with the twelve table rows
and the breadcrumb data in the HTML, and carries no robots header.

Two things are still outstanding:

1. **Titles and descriptions for the seven new pages**, in Marketing → SEO & GEO → Pages. The
   platform is still serving its own template: `/compare/demean-vs-memotag` has the browser
   title "Compare Demean Vs Memotag | Demean" rather than the one its route declares. Paste
   each from the table above; the longer descriptions are in the route files.
2. **`llms.txt` opens with "across 60 pages"** while listing twelve. That count is the app's
   total route count, not its public pages, and it is wrong in the one file meant to describe
   the site to a machine. Correct it wherever the dashboard allows, or raise it with Base44.

`robots.txt` needs no change; see `docs/SEO_INDEXING.md` for what it must keep saying and the
one open decision about training crawlers.

## Release checklist for Search Console, after the above is published

1. URL Inspection, live test, for each of the six: fetch successful, indexing allowed,
   canonical is the page itself.
2. Confirm `sitemap.xml` holds the six comparison URLs and no account utilities.
3. Re-submit `sitemap.xml` once. Submitting repeatedly does not make indexing faster.
4. Request indexing once for each of the six.
5. After four weeks, read impressions and clicks per comparison page, and watch whether
   non-brand queries ("dementia care app", "alternative to …") appear at all. Do not optimise
   for the number of indexed pages.

## Adding another competitor

Add an entry to the registry with its sources read and dated, add a route file next to the
others, and add its path to `PUBLIC_PAGES`. The tests fail if any of the three is missed. Give
it genuinely original content: a page that says nothing a reader could not get from the hub is
the thin page this work was supposed to avoid.
