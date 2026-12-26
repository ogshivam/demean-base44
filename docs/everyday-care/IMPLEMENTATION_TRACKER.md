# Everyday care release — implementation tracker

Branch `feature/everyday-care-transformation`, from `main` at `c5f8f92`. Updated 2026-12-27.

Statuses used: IMPLEMENTED AND VERIFIED · IMPLEMENTED BUT NOT FULLY VERIFIED · PARTIALLY IMPLEMENTED · BLOCKED BY EXTERNAL CONFIGURATION · REQUIRES REAL DEVICE VALIDATION · REQUIRES HUMAN OR CLINICAL REVIEW · NOT IMPLEMENTED.

"Verified" below means lint, 409 automated tests and a production build. **Nothing in this branch has been exercised on a signed-in screen**: the local server cannot reach Base44, and the live site runs the previous build until this is deployed and published. So no row is marked IMPLEMENTED AND VERIFIED.

## P0 — release blockers

| Item | What was wrong | What changed | Status |
|---|---|---|---|
| QA2-01 patient acknowledgement | "I've done this" was hidden until the exact minute a reminder fell due, while Today lists a reminder under "Now" from 45 minutes before. The card showed only "Remind me later" and "Ask for help". | A reminder can be marked done from the moment it is listed under Now (`ACKNOWLEDGE_EARLY_MINUTES`, enforced on the server too). A reminder further off says when it is for and offers only help. A postponed reminder can still be marked done. Patients can set a non-important reminder aside for today. | IMPLEMENTED BUT NOT FULLY VERIFIED |
| QA2-02 observation persistence | Save indexed a paged result as a list, never found the day's row, and created a new one each time. The form never loaded what was saved. A blank form could overwrite a day. "Today" was the UTC date. | The day's record is found, merged field by field, loaded back into the form, and labelled "Update". A second person's newer edit is refused with 409 and shown. Earlier days are listed. "Today" is the care space's day. Same fix for daily functioning logs. Existing duplicate rows are left in place; the newest is read. | IMPLEMENTED BUT NOT FULLY VERIFIED |
| QA2-03 rate limits | A refused background refetch put the query in error and every screen swapped its loaded content for an error panel. Bootstrap was re-read every 30 seconds of navigation. | Loaded data survives a 429, a 5xx or a dropped connection, with one notice. Default staleness 60 s, bootstrap 5 min. The error panel waits out a rate limit before allowing retry. 4xx is never retried. | IMPLEMENTED BUT NOT FULLY VERIFIED |
| QA2-04 permission refusal | Six error panels were not given the error, so a refusal read as a failure. | All shared error panels receive the error. A refusal says the area is not shared, names the owner, offers "Go back", and offers no retry. A 401/403/404 never leaves data on screen. | IMPLEMENTED BUT NOT FULLY VERIFIED |
| QA2-05 Home Display scheduling | A postponed reminder stayed under "Now". Both screens used the minute the payload was loaded, so a screen left open drifted. | One module (`dayBuckets.js`) places a postponed item at the time it returns; Home Display shows that time. Both screens read the device clock in the care space's zone. A saved copy from another day is labelled and its plan is not shown as today's. | IMPLEMENTED BUT NOT FULLY VERIFIED |
| QA2-06 translations | 35 hardcoded English strings; role names and invitation statuses printed from the record. | All moved to `en`/`hi`/`mr`. Role and status labels go through `labels.js`. Report period wording was fixed in PR #5. | IMPLEMENTED BUT NOT FULLY VERIFIED; Hindi and Marathi REQUIRE HUMAN REVIEW |
| QA2-07 data export | — | Not touched. Needs a signed-in session to request, download and open a real archive. | NOT IMPLEMENTED (verification outstanding) |
| Session recovery (1.2) | — | Unchanged from V3.2: drafts exist for a new memory and for onboarding only. Other forms still lose text on session expiry. | PARTIALLY IMPLEMENTED |

## P1 — core transformation

| Item | What changed | Status |
|---|---|---|
| Caregiver navigation | Six headings became Today, Plan, Memories, Family, Reports and Settings. No route or permission check changed. Caregiver observations, previously reachable only by typing its address, has an entry. | IMPLEMENTED BUT NOT FULLY VERIFIED |
| Patient navigation | Six destinations became Today, My memories, Talk to Ada, My people. "Ask for help" is in the header of every screen. Moments and Activities are tiles on Today. | IMPLEMENTED BUT NOT FULLY VERIFIED; REQUIRES REAL DEVICE VALIDATION at 320–430 px |
| Caregiver preview read-only | A caregiver viewing Today sees a banner and no action buttons until they choose "Mark things on their behalf". | IMPLEMENTED BUT NOT FULLY VERIFIED |
| Unconfirmed reminder follow-up | 30 minutes after a reminder was last delivered with no acknowledgement, owners and caregivers with the reminders grant get one notice. Fixed defaults; no per-reminder configuration. | PARTIALLY IMPLEMENTED; delivery BLOCKED BY EXTERNAL CONFIGURATION until the scheduled workflow is confirmed running |
| Notification setup | Test notification now asks "did it appear?" and records the last confirmed arrival on the device. Caregivers can set up their own device and preferences in Settings. | IMPLEMENTED BUT NOT FULLY VERIFIED; REQUIRES REAL DEVICE VALIDATION |
| Caregiver dashboard | Shows postponed and set-aside reminders as such, not as "waiting". Not redesigned. | PARTIALLY IMPLEMENTED |
| Home Display | Timing fixes above only. No acknowledgement on the display, dimming, stay-awake or trusted-device setup. | PARTIALLY IMPLEMENTED |
| Guided onboarding, device management, daily family summary | — | NOT IMPLEMENTED |
| Responsive audit at 14 widths | Not rerun for the changed screens. | NOT IMPLEMENTED |

## P2 and later

Ada improvements and safety suite, cognitive activities, handover, consultation report changes, caregiver wellbeing, feedback, admin operating insights: NOT IMPLEMENTED in this branch. See `EVERYDAY_CARE_ROADMAP.md`.

## Why some things were not built

- `base44/entities/`, `base44/workflows/` and `base44/agents/` may not be edited from this repository (AGENTS.md). Configurable follow-up, device records, a feedback inbox and a daily-summary schedule each need a new field or entity. They need the schema added in the Base44 builder first.
- The brief is sixteen phases. This branch is the P0 set and the P1 items that needed no schema.
