# Responsive regression report — `release/adaptive-experience`

> **Superseded in part by V3.2 (2026-12-25).** The scripts this report describes as living
> outside the repo are now `tools/browser-qa/` and are tracked. The public matrix was rerun
> there with the overflow clip lifted: 13 routes x 15 viewports, 195/195 PASS, plus Hindi and
> Marathi at three widths. Authenticated routes are still unverified. Current state:
> [v3.2-product-quality.md](v3.2-product-quality.md).

Branch `release/adaptive-experience`, integration commit `15dddc1` plus the
accessibility fixes recorded below. Date: 2026-12-24.

This report separates what was **implemented** from what was **observed**. A clean
`npm run build` is not evidence of good responsive behaviour, and browser emulation is
not evidence of physical-device behaviour.

## Method

Headless Chrome (real Chrome channel, not Chromium) driven by Playwright against the
local dev server at `http://localhost:5173`. Per route, per viewport:

- navigate, wait for `networkidle` plus 700ms
- measure `documentElement.scrollWidth - clientWidth` (horizontal overflow)
- collect console errors matching `hydrat|Minified React` and any `pageerror`
- screenshot full page at 390, 768 and 1440 for review by eye

Viewports (12):

| Width × height | Stands for |
| --- | --- |
| 320 × 568 | smallest phone still in use |
| 360 × 800 | common Android |
| 390 × 844 | iPhone 14/15 |
| 430 × 932 | iPhone Pro Max |
| 600 × 960 | small tablet / large phone landscape |
| 768 × 1024 | iPad portrait |
| 820 × 1180 | iPad Air portrait |
| 1180 × 820 | iPad Air landscape |
| 1280 × 720 | small laptop |
| 1440 × 900 | laptop |
| 1920 × 1080 | desktop |
| 2560 × 1440 | wide desktop |

## What was observed

**Public and auth routes — 12 routes × 12 viewports = 144 page loads.**

`/`, `/features`, `/how-it-works`, `/for-families`, `/privacy`, `/terms`, `/login`,
`/register`, `/forgot-password`, `/reset-password`, `/unsubscribe`, `/oauth/consent`.

Result: **zero horizontal overflow, zero hydration errors, zero page errors** at every
viewport. The hydration result matters: six of these routes failed hydration before
`15fb728` (a nested `<a>` from `<Link><Brand /></Link>`, and an `isAuthenticated`-gated
header button rendering differently on server and client).

**Authenticated routes — not verified.** A signed-in run was attempted on 2026-12-24 and
failed before it started: the local login screen answered **"Invalid app ID"**, because
`VITE_BASE44_APP_ID` was unset on the dev server (`src/lib/app-params.js:37`). A gitignored
`.env.local` with that id and `VITE_BASE44_APP_BASE_URL` fixes it — see
`docs/adaptive-release-readiness.md` for the exact two lines. Local sign-in works now; the
run still needs a person to type the password.

 `/patient/today`, `/caregiver/dashboard` and
`/admin` were loaded at all 12 viewports and redirect cleanly to `/login` with no errors.
That proves the redirect, not the layout. The Base44 session does not survive a fresh
browser launch, so an automated run always starts signed out, and nobody signed in during
this release. **49 of 61 routes have never been looked at on any viewport.**

## Accessibility findings and fixes (this commit)

Scanned the 12 public/auth routes at 390 and 1440 for: targets under 44px, `<img>` without
`alt`, `<h1>` count, heading-level skips, form fields without a label, missing `lang`.

| Finding | Where | Fix |
| --- | --- | --- |
| Heading level skipped `h1 → h3` | `/` — `HowItWorks` steps were `<h3>` in a section with no `<h2>` | steps are now `<h2>` |
| Header "Sign in" 36px tall, "Get started" 36–40px tall on a phone | `MarketingShell` (5 pages), `index.jsx` | `min-h-11` below `sm` |
| Closing CTA 40px tall on a phone | `MarketingShell`, `index.jsx` | `min-h-11` |
| Standalone text links 16–20px tall on a phone | `LoginPage` "Forgot password?", `ForgotPasswordPage`, `ResetPasswordPage`, `MfaFlow`, `/unsubscribe` | `inline-flex min-h-11 items-center` below `sm` |

After the fixes, the 390px scan is clean except two links that are **inline inside a
sentence** — "Create one" on `/login` and "Log in" on `/register`. WCAG 2.5.8 exempts
targets inline in a block of text; padding them would break the sentence. Left as is
deliberately.

No missing `alt`, no unlabelled form field, exactly one `<h1>` per page, `lang` present.

## Not covered

- Any authenticated route, at any viewport (needs one sign-in per browser run).
- Any physical device. All of the above is desktop Chrome emulation.
- Colour contrast, screen-reader output, keyboard-only traversal, reduced-motion.
- `/onboarding`: its UI lives in `src/components/onboarding/OnboardingForm`, which was
  outside every workstream's owned paths and was not touched or checked.

## Reproduce

```
npm run dev                                   # in the repo
node qa-matrix.js                             # ROUTES=... OUT_DIR=... SHOOT=1
node a11y.js
```

Both scripts live outside the repo (they depend on Playwright, which is not a dependency
here and must not be added). They are 40 lines each and are reproduced in full in the
pull request description for `release/adaptive-experience`.
