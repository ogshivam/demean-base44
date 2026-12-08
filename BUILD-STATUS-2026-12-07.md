# Demean — what is actually built, verified against the code

**Date:** 2026-12-07
**Method:** static inventory of the repository, cross-checked against the deployed app (all 31 authenticated routes loaded, write paths exercised). Companion documents: `AUDIT-2026-12-06.md` (security) and `FUNCTIONAL-AUDIT-2026-12-06.md` (functional bugs).
**Purpose:** a baseline of what exists before any remediation lands, so "fixed" can be told apart from "never built".

## Scale

| | Count |
| --- | --- |
| Entities (`base44/entities/*.jsonc`) | 31 |
| Route files (`src/routes/`) | 49 |
| Server functions (`createServerFn`) | **117**, across 26 modules |
| Components | 88 app + 52 shadcn/ui |
| Lines of JS/JSX | 29,237 |
| Commits | 45, spanning **2–5 December 2026** |
| Tests | 2 files, 5 tests, all passing |

Four days of elapsed build time for 29k lines. That matters when reading the audits: the defect pattern is almost entirely *unfinished edges* — missing `isError` branches, unpaginated lists, one missing filter — rather than broken architecture. The architecture is sound and the audits say so.

## Backend: complete and fully wired

**All 117 server functions are reachable from the UI.** I checked each exported name against `src/routes`, `src/components` and `src/hooks`. Five appeared unreferenced — `getBootstrap`, `getMediaUrls`, `getPushSetup`, `savePushSubscription`, `switchCareSpace` — and all five are false positives, called through hooks in `src/lib` (`useCareSpace`, `useMediaUrls`, `usePushNotifications`, `useSwitchCareSpace`).

**There is no dead backend code.** Every entity is referenced by server code.

| Domain | Server fns | Status |
| --- | --- | --- |
| Access, members, invitations, permissions, care spaces | 25 | Complete |
| Memories | 14 | Complete |
| Voice check-ins | 11 | Complete |
| Reminders | 7 | Complete, but **no `end_date`** — every recurrence is perpetual (A13) |
| Erasure | 7 | Complete, untested end to end |
| Priority board | 6 | Complete; legacy quadrant mapping is wrong (E6) |
| Companion voice calls | 6 | Complete; no rate limit, orphaned sessions (B22, B23) |
| Archive / restore | 6 | Complete |
| Suggestions | 5 | Complete |
| Admin | 5 | Complete, correctly data-minimised |
| Stories / contribute | 4 | **Missing `updateStory`** — a returned story cannot be resubmitted (B15) |
| Routines + logs | 8 | Complete |
| Push | 4 | Complete in code; **delivery never verified** |
| Exports | 4 | Complete; synchronous, can stall (E8) |
| Engagement, trends, insights, today, moments, search, check-ins, notifications, narration, reminder-AI | 29 | Complete |

Two genuine gaps in the backend, both already filed: **no `end_date` on reminders**, and **no `updateStory`**.

## Features: built vs. reachable vs. verified

"Reachable" means a user can get to it in the deployed app. "Verified" means I exercised it.

| Feature | Built | Reachable | Verified live |
| --- | --- | --- | --- |
| Auth: login, register, OTP, forgot/reset, MFA, consent | Yes | Yes | Login, bad login, enumeration probe, session handling |
| Onboarding, care-space creation | Yes | Yes | Redirect only (already onboarded) |
| Memory library, detail, create, edit | Yes | Yes | **Create and edit exercised** |
| Archive / restore | Yes | Yes — but the archive trigger is an **unlabelled icon button** (N1) | **Archive and restore both exercised** |
| Photo upload, compression | Yes | Yes | **No** — needs real HEIC/EXIF files (B6, B7) |
| Voice notes, transcription | Yes | Yes | No |
| Search across memories/reminders/routines/people | Yes | Yes | **Yes** — 8 query probes; escaping and case-insensitivity confirmed |
| Reminders: one-off, daily, weekly, monthly, custom | Yes | Yes | **Acknowledge and snooze exercised — both defective** (A4, A7) |
| Reminder delivery (push) | Yes, in code | Needs config | **No. Largest untested area.** UI says "Delivery not confirmed" |
| Routines + daily logs | Yes | Yes | Rendered only |
| Patient Today | Yes | Yes | **Yes**, incl. 390px and a11y measurement |
| Daily check-in (mood + note) | Yes | Yes | Rendered; share-default defect confirmed (U4) |
| Voice check-ins + review queue | Yes | Yes | Rendered only |
| Companion Q&A | Yes | Yes | **Yes — caregiver-only title leak confirmed** (B1) |
| Companion voice calls (WebRTC) | Yes | Yes | No — needs a microphone |
| Moments slideshow | Yes | Yes | Rendered |
| Priority board (4 quadrants) | Yes | Yes | Rendered |
| Stories / contributor flow | Yes | Yes | Rendered; **no resubmit path** (B15) |
| Engagement, trends | Yes | Yes | Rendered |
| Activity / audit log | Yes | Yes | **Yes** — confirmed it records every action |
| Export | Yes | Yes | No |
| Erasure requests | Yes | Yes | No — irreversible |
| Admin console (5 screens) | Yes | Yes | **Yes** — correctly shows counts only, no patient content |
| Offline copy, PWA install | Yes | Yes | No |
| i18n (en / hi / mr) | **Partial** | Sidebar only | **Yes** — 155 keys, 27 of 38 routes at 0% |

**Nothing in the feature list is missing outright.** Every capability named in the PRD has code behind it and a route in front of it. The gaps are depth, not breadth.

## Tests — corrected

My earlier statement that this repo has no test harness was **wrong**:

```
$ node --test tests/*.test.js
✔ check-in management is restricted to owners and specifically granted caregivers
✔ rejects impossible calendar dates
✔ monthly reminders clamp to the last day without shifting following months
✔ custom intervals respect the start date
✔ completed reminders take precedence over delivery and snooze
ℹ tests 5   ℹ pass 5   ℹ fail 0
```

What exists: `tests/permissions.test.js` and `tests/recurrence.test.js`, using Node's built-in `node:test` — no framework, no dependency. All 5 pass. They cover exactly the two modules most worth unit-testing, and they are well chosen.

What is missing:
- **No `test` script in `package.json`** (`dev`, `build`, `lint`, `lint:fix`, `preview` only), so nothing runs them.
- **No CI**, so nothing enforces them.
- `node --test tests/` (directory form) **fails** on this Node version; it needs the glob `node --test tests/*.test.js`.
- Coverage is 2 of 26 server-function modules and 0 of 88 components.

**Smallest useful change:** add `"test": "node --test tests/*.test.js"` to `package.json`. That is one line and immediately makes the existing tests real.

## Verified-correct architecture

Carried from the audits so this baseline is not read as uniformly negative:

- All 31 entities have RLS fully disabled, and the app compensates correctly: **every one of the 117 server functions carries `requireUser`**, every input has a bounded zod validator, and the active care space is re-derived server-side from the caller's own `Member` rows — never trusted from the request.
- No anonymous path to patient data. The two sensitive API routes (`companion/context`, `reminders/dispatch`) both reject unauthenticated callers.
- Timezone handling is correct, traced end to end in `Asia/Kolkata`.
- `safeReturnTo` survived 14 open-redirect probes.
- Secrets hygiene is clean; nothing secret is committed.
- No `innerHTML`, `eval`, or user-data XSS sink anywhere in `src/`.
- Deletion is soft throughout; restore is precise.
- Zero console errors across all 31 routes.

## Corrections this verification produced

Running the inventory overturned two of my own earlier findings. Both are fixed in the functional audit:

| Earlier claim | Verified reality |
| --- | --- |
| "There is no way to archive or delete a memory from the UI" (N1, High) | **Wrong.** `deleteMemory` is wired at `memories.$memoryId.jsx:39`, the trigger is at `:76`, the confirm dialog is well written, and I used it successfully. The real defect is that the trigger is an **unlabelled icon-only button** — downgraded to Medium, reframed as an accessibility defect. My DOM query had filtered out empty-text buttons, which hid it |
| "This repository has no test harness" | **Wrong.** 5 tests exist and pass. The defect is that no script or CI runs them |

Both errors were the same kind: inferring absence from a search that could not have found the thing. Recorded here because the same trap applies to anyone reading these documents — a finding that says "X is missing" deserves a direct check before someone builds X a second time.

## Baseline summary

| | |
| --- | --- |
| Feature completeness | High — every planned capability is built and reachable |
| Backend wiring | Complete — 117/117 server functions reachable, no dead code |
| Architecture and security posture | Sound — see the verified-correct list |
| Defect profile | Unfinished edges: missing error branches, unpaginated lists, one missing visibility filter, one unlabelled control |
| Test coverage | 5 unit tests, passing, not wired to anything |
| Biggest untested area | **Reminder delivery** — the core safety path, still unverified end to end |
| Open findings | 62 across the two audit documents |
