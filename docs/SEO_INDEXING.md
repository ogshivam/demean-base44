# Search indexing — what the code controls, and what it does not

Written after the Search Console audit of 31 December 2026, which found Google holding five
pages for this site: the homepage and four account utilities (`/login`, `/forgot-password`,
`/reset-password`, `/mfa`). Five of the six pages written to be found were not indexed.

## What was measured on the live site

Anonymous requests with a crawler user agent, 31 December:

| Address | Status | `robots` | Canonical | Title and description served |
|---|---|---|---|---|
| `/features` | 200 | none | self | `Features \| Demean` · "Features on Demean. A compassionate companion for people living with dementia…" |
| `/login` | 200 | none | self | `Login \| Demean` · same template |
| `/onboarding` | 200 | none | self | `Onboarding \| Demean` · same template |
| `/caregiver/dashboard` | 200 | none | self | `Caregiver Dashboard \| Demean` · same template |
| `/unsubscribe` | 200 | **noindex** | self | `Unsubscribe \| Demean` · same template |

Two things follow, and they decide who can fix what.

**A route's `robots` meta reaches the crawler; its title and description do not.**
`/unsubscribe` is the only route whose `head()` declares `noindex`, and it is the only one
whose served HTML carries it. It is still listed in `sitemap.xml`, so its dashboard "In
search" toggle is on — the `noindex` can only have come from the route. Meanwhile every page's
`<title>`, `<meta name="description">` and `og:title` are platform templates, not the strings
the routes declare: `src/routes/features.jsx` asks for "What's inside Demean — memories,
routines and a voice companion" and the crawler receives "Features | Demean".

**A private screen served an indexable shell.** `/caregiver/dashboard`, `/admin/platform`,
`/contribute` and `/onboarding` each answered an anonymous request with 200, a canonical
pointing at themselves and nothing telling a crawler to leave. No patient or family content
was in them — the private layout renders with `ssr: false`, so the shell is empty — but an
empty private page still does not belong in an index.

## What the code now does

`src/lib/publicPages.js` holds an allowlist of the six pages meant to be found: `/`,
`/features`, `/how-it-works`, `/for-families`, `/privacy`, `/terms`. An allowlist, not a
denylist, so a new private route is excluded until somebody adds it on purpose. A path that
cannot be read is treated as not indexable, never as the homepage.

Two mechanisms, because neither covers everything:

1. **`X-Robots-Tag: noindex`**, set by the request middleware in `src/lib/auth-middleware.js`
   on every document response outside the allowlist. A header, because the private layout's
   `head()` never reaches an anonymous crawler under `ssr: false`, and because a header covers
   an address carrying a query string — the patient's Today screen redirects to `?call=false`.
   Only requests that accept `text/html` are marked.
2. **`{ name: "robots", content: "noindex" }` in the route head** of `/login`, `/register`,
   `/forgot-password`, `/reset-password`, `/mfa`, `/oauth/consent`, `/unsubscribe` and
   `/onboarding`. These render server-side, and the live site proves a route's robots meta
   survives the platform's head injection.

Verified on a local dev server, which answers a document GET without needing Base44 (the
client is created lazily, after the header is set):

| Request, with `Accept: text/html` | `X-Robots-Tag` |
|---|---|
| `/caregiver/dashboard`, `/admin/platform`, `/login` | `noindex` |
| `/patient/today` | 307 to `?call=false`, and that 200 carries `noindex` |
| `/`, `/features`, `/privacy` | none |

Check it the same way after a deploy. `curl -I` alone will not show it: that sends
`Accept: */*`, the middleware only marks documents, and the absent header would look like a
failure. Use `curl -sI -H 'Accept: text/html' https://demean.online/caregiver/dashboard`.

### Confirmed in production, 31 December 2026

Published and measured with a crawler user agent:

| Request, with `Accept: text/html` | `X-Robots-Tag` |
|---|---|
| `/caregiver/dashboard`, `/admin/platform`, `/login` | `noindex` |
| `/compare`, `/features` | none |

So the platform's document post-processing **does** preserve the header. Two things follow.

`/onboarding`'s served HTML contains **no** robots meta, although its route declares one. That
settles the open question: under `ssr: false` a route's `head()` never reaches an anonymous
crawler, so for everything under `_authed` the header is the only mechanism, and it works. The
`noindex` declared in `_authed/onboarding.jsx` is inert today; it is left in place because it
costs nothing and starts working if that route ever renders server-side.

The four pages Google actually indexed — `/login`, `/forgot-password`, `/reset-password`,
`/mfa` — render server-side, so they carry both the header and the route-head meta.

`tests/indexing-allowlist.test.js` pins both, and asserts that no public page declares
`noindex`. The guard is against someone inverting the list and removing the homepage.

**Indexing is not what keeps a private screen private.** The sign-in gate and the server's
access checks do that. This only stops empty shells and account pages from appearing in
results.

## What the code must not do

- **Do not disallow the account pages in `robots.txt`.** A crawler has to fetch a page to see
  that it should drop it. The four utilities already in the index are exactly the ones that
  need dropping, and a disallow would hide the signal that removes them.
- **Do not add a sitemap route.** `sitemap.xml`, `robots.txt` and `llms.txt` are generated by
  the platform; a second generator would compete with it.
- **Do not apply a document-level 401 to app routes.** It would break the sign-in gate.
- **Do not create a 200 response, a redirect or a GET endpoint for the analytics path** that
  appears as a 404 in the crawl report. It is `POST`-only telemetry, not a page.

## robots.txt — what it must keep saying

The live file, which the owner now maintains in the dashboard in place of the platform's:

```
User-agent: *
Allow: /

Sitemap: https://demean.online/sitemap.xml
```

That is correct and should stay as it is. The single `*` group already allows Googlebot and
OAI-SearchBot, and the sitemap line is read independently of any group.

Two things not to do to it:

- **Never add a `Disallow` for the account pages.** A crawler has to fetch a page to see the
  `noindex` that drops it, and the four utilities in Google's index are exactly the ones that
  need dropping. Blocking them freezes them in results.
- **Do not add a `User-agent: Googlebot` group** unless it repeats every rule. A crawler obeys
  only the most specific group that matches it, so a new group makes it ignore `*` entirely.

One decision is open and belongs to the owner, not to this file's current state: `*` allows
crawlers that gather training data (GPTBot, CCBot) as well as those that answer searches
(Googlebot, OAI-SearchBot). Search discovery and model training are different things. If only
the first is wanted, that is a `User-agent: GPTBot` / `Disallow: /` group added deliberately —
not a side effect of an SEO change.

## Advertising telemetry, checked and not changed

Read only, because the audit asks for investigation rather than edits here.

`loadGoogleAds()` is called from `MarketingShell.jsx` and the home route only, so the tag is
not loaded inside a care space. `trackSignupConversion()` fires once when a new account first
appears, guarded by a 24-hour window and a per-account key on the device. The conversion
payload carries a value, a currency, the Ads destination, a transaction id and the click id —
no care-space id, no health detail, no patient content.

One thing worth knowing rather than fixing: the platform's injected tag reports
`page_url: location.origin + location.pathname`, so the query string never leaves the device,
but the path does. A new account lands on a route such as `/caregiver/dashboard` or
`/onboarding`, which carry no identifier. A path that embedded a record id would. Nothing
sends one today.

Which URL the Ads account uses as its final destination, and the suspension itself, stay with
the owner.

## What only the owner can do

**In the Base44 dashboard** (Marketing → SEO & GEO → Pages). Leave platform SEO on.

- Set "In search" **off** for `/login`, `/register`, `/forgot-password`, `/reset-password`,
  `/mfa`, `/oauth/consent`, `/unsubscribe` and every app route, so they leave `sitemap.xml`
  and `llms.txt`. The sitemap currently lists 13 URLs, seven of them account utilities.
- Set "In search" **on** for the six public pages only.
- Give each of the six its own title and description in the Pages table. The code cannot:
  the platform replaces both. The wording the routes already carry is a reasonable starting
  point, and every claim in it has to match what the product actually does — no guaranteed
  reminders, and no promise that everything is exportable or erasable until the device tests
  have passed.

**In Search Console**, after the above is published and verified.

- Inspect each of the six public pages live, then request indexing once each.
- Inspect the four indexed utilities live, confirm the crawler can see `noindex`, and let
  Google reprocess them. Use Removals only for an exact URL that must disappear sooner, never
  a domain or a broad prefix, and only after the `noindex` is live — a temporary removal lasts
  about six months and secures nothing.
- Re-submit the sitemap once, after its contents are the six public URLs.
- Do not request indexing of `/register`, `/oauth/consent`, `/unsubscribe` or any app route.

Requesting indexing is not a promise of being indexed, and asking repeatedly does not make it
faster. The Google Ads suspension is a separate account review and nothing here speaks to it.

## Order

Dashboard toggles and titles → deploy and publish this code → re-check the live HTML and the
sitemap → then the Search Console steps. Starting with Search Console, before the pages
themselves are right, asks Google to re-crawl the wrong inventory.
