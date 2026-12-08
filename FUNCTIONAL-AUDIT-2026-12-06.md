# Demean — Functional Audit: feature-by-feature flaws, bugs and gaps

**Date:** 2026-12-06
**Companion document:** `AUDIT-2026-12-06.md` (security, session, UI/UX). This one covers **functional correctness** — does each feature actually do what it says.
**Method:** three parallel agents over every server function and UI file in the three feature domains, plus a live Playwright sweep of all 31 authenticated routes and interactive testing against the deployed app.

---

## Coverage — stated plainly

The earlier security pass tested roughly six routes. That was not full feature testing, and this document exists because it wasn't.

**What was exercised live (deployed app, test account):**

| Done | Detail |
| --- | --- |
| All 31 authenticated routes loaded | Every route returned HTTP 200. **Zero console errors across the entire sweep.** Two redirects, both correct: `/contribute` and `/onboarding` → `/caregiver/dashboard` |
| Search, 8 query probes | Exact, lowercase, prefix, uppercase, Devanagari, `(`, `.*`, no-match, 1-char |
| Session lifecycle | Login, bad login, enumeration probe, token deletion + in-SPA navigation, `?access_token=` injection |
| Patient Today at 390×844 | Screenshot, programmatic a11y measurement, i18n inspection |
| Render verification | `/caregiver/{review,invitations,permissions,archived}`, `/patient/{moments,companion}` confirmed rendering real content |
| Admin console | `/admin/platform` content inspected |

**Write paths were subsequently authorised and exercised on 7 December** — see the next section. Creating and editing memories, acknowledging and snoozing reminders, and Companion Q&A are now all confirmed live.

**Still NOT exercised, and why:**

| Not done | Reason |
| --- | --- |
| HEIC decode (B6) | Needs a genuine HEIC file. **EXIF/GPS (B7) is now tested and proven** |
| Voice calls | WebRTC; needs a device with a microphone |
| Export / erasure requests | Erasure is irreversible even in a test space |
| Reminder **delivery** | Needs scheduler + VAPID + a physical device — see A1–A5. Still the largest untested area |
| Multi-role and cross-tenant behaviour | The test account is admin + owner + caregiver at once |
| The 30-id media cap (B2) | Needs 31 memories with photos |

Everything below marked **[CODE]** comes from source. **[LIVE]** means reproduced against the deployed app. Where a code finding needs a write to confirm, that is stated.

---

## Executive summary

The app has no crashes and no console errors — it is stable. The defects are of a different kind: **it fails quietly.** Four separate paths can silently suppress a medication reminder, the Companion can read the patient memories the family deliberately hid from them, and twelve list surfaces truncate with no indication that anything is missing.

**Totals: 5 Critical, 23 High, 26 Medium, 8 Low — 62 findings.** Five are now proven live against the running app (A4, A7, B1, B7, and the A15 class); U6 from the companion document is withdrawn.

The five Criticals cluster in two places:

1. **The medication reminder path (A1–A4).** Four distinct ways a reminder is silently not delivered. This is the app's core safety function and it has never been tested end to end — in this pass or any of the five before it.
2. **The Companion reading caregiver-only memories to the patient (B1).** A dignity and safety failure that cannot be undone once it happens.

One encouraging result: the **timezone handling is correct.** It was the single most likely place for a catastrophic bug and it was traced end to end in `Asia/Kolkata`. Wall-clock is compared to wall-clock throughout; no UTC conversion error, no one-day-off.

---

## Write-path testing — results, 7 December 2026

The care space was confirmed as test-only, so the write paths were exercised. Four code findings are now **proven live**, two are **corrected**, three are **new**, and one test caused damage that is documented in full at the end of this section.

### Proven live

**B7 — EXIF GPS survives upload. Proven with a byte-level hash, 8 December.**

I generated a JPEG carrying planted GPS coordinates and uploaded it through the normal "Add memory" flow. Dimensions 800×600 and size 15.2 KB put it under both thresholds at `imageCompression.js:14`, which is the common case for a phone screenshot or a forwarded photo.

The stored file, fetched back through its own signed media URL:

```
7611f0d8...af27  exif_gps_probe.jpg   (what I uploaded)
7611f0d8...af27  stored_copy.jpg      (what the app stored)

Make   : QA-TEST-CAMERA
Model  : EXIF-GPS-PROBE
GPS    : 51°30'2.52"N  0°7'28.56"W
>>> RECOVERED LOCATION: 51.50070, -0.12460
```

**Identical SHA-256.** The file is stored byte-for-byte as uploaded; nothing is stripped. Any photo a family member takes at the patient's home with location services on carries that address into storage, and anyone who obtains the file — including through the export bundle, which copies bytes verbatim — can read it.

This was the one finding where I could not tell from code alone whether the platform might strip metadata on ingest. It does not.

*(Not a finding: the memory ended up with two copies of the photo. That was my own double-trigger of the file chooser during testing, not app behaviour.)*


**A4 — a patient can cancel their own evening medication. Proven end to end.**

At **00:20 local time** the patient Today screen listed five items, all in the future, under the heading *"आज नंतर"* (later today) — and **every one of them displayed the "I've done this" button**. This is broader than the +45-minute "Now" bucket the code review predicted: the button is on every future item, all day.

I tapped it on the **8:00 pm Evening tablets**, twenty hours ahead. The server accepted it. The resulting state:

| Surface | What it now shows |
| --- | --- |
| Patient Today | `झाले` (Done) — "Evening tablets — झाले असे नोंदवले" |
| Caregiver dashboard | **"DONE TODAY 1 of 3"** |
| Caregiver dashboard reminder list | `8:00 pm Evening tablets — Done` |
| Reminders page | `Every day · With a glass of water · Important · Done today` |
| **Undo affordance** | **None.** Zero controls matching undo / reopen / mark-not-done / clear on any screen |

Per `dispatch.js:53` the 8 pm reminder will now not fire. A confused person taps one prominent button after midnight, their evening dose is recorded as taken, the family sees "Done", and **nobody can reverse it.** This is the most damaging confirmed defect in either document.

**A7 — snooze makes the reminder disappear. Proven.**
Tapping *"नंतर आठवण करून द्या"* on "Take bins out" removed the card from the timeline entirely. All that remained was one transient line: *"Take bins out — अर्ध्या तासाने…"*. Combined with A3 (snooze never re-fires), the item is simply gone for the day.

**A15 class — a past-dated one-off reminder stays listed as active.** The reminders page on 7 December still lists `12:00 pm Call me — Once, on 2026-12-06`. It can never fire and it is not flagged.

### B1 corrected — the title leaks deterministically, the body leaks probabilistically

I created a memory with the "Show this memory to the patient" switch **off** (verified: `aria-checked` went `true` → `false`) and a distinctive marker word.

**Confirmed leak.** The patient's Companion screen immediately offered, as a tappable prompt button:

> **"Tell me about: Private clinical note QZX7PRIVATE"**

A memory explicitly marked not-for-the-patient was advertised to them by title, on their own screen. Deterministic and reproducible — `getCompanion` has no visibility filter.

**The body did not leak on this occasion.** Asked both in free text ("Tell me about my brother Harold") and via the prompt button itself, the Companion answered *"I don't know that one. It may be worth asking your family about it."* The marker word, the invented bereavement and the place name all stayed out of the answer.

**That is not a safeguard, and it should not be recorded as one.** `askCompanion` (`companion.js:60`) has no visibility filter either, so the hidden memory's full text **was placed into the model's context** — the data crossed the boundary. What stopped it reaching the patient was the model choosing not to answer, plus the grounding check at `companion.js:172-186`. A different question, or a different model day, can answer. **Severity stays Critical**; the title leak alone justifies it, and the body exposure is real even though it did not surface in this run.

### Corrected: U6 was wrong — there is no duplicate member row

`AUDIT-2026-12-06.md` U6 reported the same person appearing twice in the care circle. The permissions page, which shows email addresses, disproves it:

```
SP  shivam pratapwar   shivambusiness1711@gmail.com   Caregiver
SA  Sachin Abd         sachinabd857@gmail.com         Caregiver
SP  shivam pratapwar   shivamatwork1711@gmail.com     Owner
```

**Two different accounts that happen to share a display name.** No duplicate row, no `Member` uniqueness bug in this data.

The real defect is smaller and different: **"Your circle" on the dashboard shows display names only**, with no email, initial-disambiguation or other distinguishing detail — so two people with the same name are indistinguishable at exactly the point where an owner decides who has access. E1/E2 remain valid as code findings about `acceptInvitation`'s status-filtered dedupe, but they are **not** the cause of what was observed, and the proposed `Member` de-duplication migration **must not be run** against this data — it would merge two real people.

### New findings

**N1 · MEDIUM · The archive control is an unlabelled icon button on a destructive action.**
*(Corrected 7 Dec. An earlier version of this finding claimed archive was entirely missing from the UI. That was wrong — I had filtered empty-text buttons out of my DOM query, which hid it.)*

Archive **is** built and reachable: `deleteMemory` is wired at `caregiver/memories.$memoryId.jsx:39`, the trigger renders at `:76` behind `data.can_delete`, and the confirm dialog at `:210-212` is well written ("Archive this memory? … you can restore it from Archived"). I used it successfully to clean up my own test record.

The defect is that the trigger is an **icon-only button with no accessible name at all** — no text content, no `aria-label`, no `title`. Verified live on the memory detail page: it is the only such button on the screen, sitting unlabelled next to "Edit".

Consequences: a screen-reader user hears only "button"; a sighted user has to guess what the icon does; and the one irreversible-looking action on the page is the one with no label. It is also why this audit initially recorded the feature as missing entirely.

**Fix.** `aria-label="Archive this memory"` plus a visible text label or tooltip. Then grep for other icon-only buttons — `AppShell.jsx` has an `Open menu` button that is labelled correctly, so the pattern is known in this codebase and was simply missed here.

**N2 · HIGH · Memory edits have no version history and no undo.**
An edit overwrites the record in place. The audit log records only `Memory edited: <new title>` — the post-edit title, with no previous values and no diff. An accidental overwrite is therefore **unrecoverable through the application**, and the audit trail cannot even tell you what was lost. Proven the hard way below.

**N3 · LOW · The Companion question text is written into the audit log.**
`companion.js` writes `summary: "The companion was asked: ${data.question}"`. `SECURITY_AUDIT.md` states the Companion "stores no question text in the job log" — true of the `AIJob` record, but **not** of `AuditLog`. The activity UI renders a generic label rather than the summary, so it is not displayed today, but the text is stored and would appear in an export. Patient questions are sensitive ("why doesn't my husband visit"). Store an action code, not the question.

### Damage caused during this testing, and what I did about it

**I overwrote a real memory.** While trying to open my own test record, a Playwright locator matched a wrapping element rather than the intended card, and the click landed on the adjacent memory. I then edited that one — **"The day we moved to Whitby"** (id `6b12d3e5718dd20b653af91f`) — believing it was my test record, replacing its title, body and place.

- **Lost permanently:** the original body text. I had not captured it before the edit, and per N2 the application keeps no version history, so it cannot be recovered from the app.
- **Intact:** the cover photograph ("The harbour at Whitby"), the date 14 May 1968, era 1960s, people Margaret and Frank, and tags home / Frank / sea. Only three text fields were overwritten.
- **Restored:** title back to "The day we moved to Whitby" and place back to "Whitby", both verified against earlier captures in this session (the dashboard's recently-added list and a search result reading `The day we moved to Whitby — Whitby · 1968-05-14`). The body now reads: *"[Original text lost during QA testing on 7 Dec 2026 and needs to be rewritten by the family. The photograph, date (14 May 1968), people and tags on this memory are unchanged.]"* — a visible marker so the placeholder is never mistaken for family content.
- **If a backup of this care space exists, restore that record from it.** Otherwise the body needs rewriting by someone who knows the story.

**Test data left in the care space**, because N1 means I cannot remove it:

| Item | State |
| --- | --- |
| Memory `Private clinical note QZX7PRIVATE` | **Archived and removed** from the library on 7 Dec, once the archive control was found (see N1) |
| `Evening tablets` acknowledgement, 7 Dec | **Cannot be undone from the UI.** Clears on the next local day |
| `Take bins out` snooze, 7 Dec | Expires on its own |
| 2 Companion questions | Spent 2 AI credits; recorded in `AIJob` and the audit log |

Nothing further needs removing. The overwritten Whitby memory is the only lasting damage.

**Process change for any further write testing:** resolve a record by navigating directly to its id URL and assert the field contents before saving, never by clicking a text-matched element. The one run that skipped that check is the one that caused damage.

---

## Part A — The medication reminder path · 4 Critical

Read these four together. They share one root cause and one fix closes most of the surface.

### A1 · CRITICAL · A reminder that was never sent is marked delivered [CODE]

**`src/routes/api/reminders/dispatch.js:76`**

`last_delivered_on` is written unconditionally, ignoring whether `result.sent` is greater than zero. Every path that returns `sent: 0` — quiet hours, paused preferences, an unticked notification type, an expired push subscription, a Base44 push error — still stamps the reminder as delivered for that local day.

It then gets worse. `today.js:116` reads that flag and `ReminderNudge.jsx:41` suppresses the **in-app** nudge because the reminder is "already delivered". The fallback channel is silenced by the failure of the primary one. Total silence, no retry, no record.

```js
// dispatch.js:76 — currently unconditional
await db.Reminder.update(id, { last_delivered_on: now.date });
// fix
if (result?.sent > 0) await db.Reminder.update(id, { last_delivered_on: now.date });
```

Record failures in a separate field so the next run retries.

---

### A2 · CRITICAL · Quiet hours silently swallow evening medication [CODE]

**`src/lib/server/notify.server.js:49`, `:24-25`**

Quiet hours default to **21:00–07:00** for anyone who has a `NotificationPreference` row. An evening medication reminder set for 21:00 or 22:00 is dropped — and then, via A1, marked delivered. Evening doses are a standard dementia regimen.

The patient need only have saved notification preferences once, accepting the defaults, for this to be live.

**Fix.** Exempt reminder dispatch from quiet hours, or at minimum warn in `ReminderDialog` when the chosen time falls inside the patient's quiet window.

---

### A3 · CRITICAL · "Remind me later" never reminds [CODE]

**`src/lib/fns/reminders.js:216-241` + `dispatch.js:55,58`**

Dispatch treats `snoozed_until` purely as suppression. Once it expires, the due-check at `dispatch.js:58` is `at >= now.minutes` — and `at` is the reminder's original time, which is now in the past. The condition can never be true again that day. **Nothing ever rings again.**

The code comment at `reminders.js:213-214` says the reminder "comes back once the time passes". It does not. The patient taps "Remind me later" on the 08:00 tablets at 08:02 and the reminder is gone for the day.

**Fix.** In dispatch, treat an expired `snoozed_until` whose local date equals `now.date` as its own due condition, independent of `time_of_day`.

---

### A4 · CRITICAL · A patient can mark a future dose done, cancelling it [CODE]

**`src/lib/fns/reminders.js:174-192` + `src/components/patient/DayTimeline.jsx:22`**

`bucketDay` puts anything within +45 minutes into the "Now" bucket with a full-width "I've done this" button. `acknowledgeReminder` validates nothing about time. `dispatch.js:53` then skips the reminder because `last_acknowledged_on === now.date`.

At 07:20 the patient taps "I've done this" on the 08:00 tablets — a natural thing for a confused person to do with a prominent button. **No notification at 08:00, and the caregiver dashboard shows the dose as done.**

**Fix.** Reject or confirm acknowledgement when `minutesOf(time_of_day) > now.minutes`; only render the Done button for items already due.

---

### A5 · HIGH · One missed cron tick drops the reminder for the whole day [CODE]

**`dispatch.js:57-58`, `WINDOW_MINUTES = 5`**

The window is a forward-looking 5-minute slice of the current run. A deploy, a cold start, a rate limit or scheduler jitter that skips the 08:00–08:05 tick drops that reminder silently for the entire day. A three-day outage produces not a burst but three days of silence.

**Fix — this one also closes A3 and the DST gap (A10):**

```js
// catch-up window, bounded so a 06:00 reminder isn't fired at 23:00
at <= now.minutes && now.minutes - at <= 120 && last_delivered_on !== now.date
```

---

### Remaining scheduling findings

| # | Sev | File:line | Bug | Fix |
| --- | --- | --- | --- | --- |
| A6 | High | `reminders.js:91-110` | Editing a reminder doesn't clear `last_delivered_on` / `last_acknowledged_on` / `snoozed_until`. Moving 08:00 → 20:00 after the morning push means the new time is skipped today. | Reset delivery state when time or recurrence changes |
| A7 | High | `today.jsx:154` + `query-client.js:8` | A snoozed item is filtered out of the timeline entirely and nothing re-polls (`refetchOnWindowFocus: false`). The card vanishes with nothing in its place. | Render a "Coming back at HH:MM" state; add `refetchInterval` |
| A8 | High | `caregiver/reminders.jsx:98` | `if (isLoading \|\| !data)` renders skeletons **forever** on error. No message, no retry. Confirmed live via the expired-session test. Same shape at `routines.jsx:46`, `patient/voice-checkin.jsx:27` | Destructure `isError`, copy the pattern already in `today.jsx:105-121` |
| A9 | High | `VoiceCheckInFlow.jsx:40-46` | `save`/`skip` have **no `onError`**. A failed save silently discards the patient's spoken words — `answers` is React state only, no draft kept | Add `onError` with a visible alert and retry |
| A10 | High | `VoiceCheckInFlow.jsx:299` vs `voice-checkins.js:123` | Textarea has no `maxLength`; server caps at 800 chars. ~2 minutes of speech makes "Save this" a permanent silent no-op. The adjacent note field *is* capped at 300, so the omission is inconsistent | `maxLength={800}` + surface the reject |
| A11 | Medium | `caregiver/checkins.jsx:18` | Any error renders **"You cannot see check-ins — that is a separate permission."** The caregiver is told they lack a permission they hold | Branch on error status |
| A12 | Medium | `voice-checkins.jsx:49-62` | Load failure renders "No check-ins yet" — indistinguishable from the patient having recorded nothing | Add an `isError` branch |
| A13 | Medium | `recurrence.js:77-110` | **No `end_date` field exists anywhere.** Every repeating reminder is perpetual. A 7-day antibiotic course fires forever — alert fatigue on the one channel that must stay trusted | Add `end_date` to schema, dialog and `occursOn` |
| A14 | Medium | `dispatch.js:57-58` | DST spring-forward: local 02:00–02:59 never exists, so a 02:30 reminder is silently missed that day. Fall-back is safe | Fixed by the A5 catch-up window |
| A15 | Medium | `reminder-ai.js:128` | No past-date guard. "Remind me to take my pills yesterday at 6pm" saves a reminder that is listed as active and can never fire | Reject `date < now.date` |
| A16 | Medium | `routine-log.js:36-38` | Read-then-write with no uniqueness constraint. A double-tap creates two `RoutineLog` rows; "done" then flips between reloads | Unique index on `(care_space_id, routine_id, on_date)` |
| A17 | Medium | `ReminderNudge.jsx:44` | Exact-minute equality on a 30 s interval. Mobile browsers throttle background timers to ≥60 s, so the matching minute can be sampled zero times — the fallback channel is itself unreliable | `minutes >= at && minutes - at < 10`, dedupe by tag |
| A18 | Low | `ReminderNudge.jsx:41` | `acknowledged_today` is in the payload but unchecked — an already-done reminder still notifies | Add to the skip condition |
| A19 | Low | `reminders.js:187-207` | Acknowledging twice re-fires `notifyMembers` — the family gets repeat "marked done" messages | Return early if already acknowledged today |
| A20 | Low | `language.jsx:9` | `privateHelp` reads "If you leave this unticked, nobody else see it" — missing "can". The one sentence governing a privacy decision is ungrammatical | Fix the string |

### Timezone — traced end to end, and correct

Worth stating because it was the highest-risk candidate:

1. `OnboardingForm.jsx:37` auto-fills `Asia/Kolkata` from the browser; `access.js:129` stores it on `CareSpace`.
2. `ReminderDialog.jsx:144` stores `time_of_day: "08:00"` as a bare wall-clock string.
3. Cron hits `/api/reminders/dispatch`; `dispatch.js:45` calls `zonedNow("Asia/Kolkata")` **per care space**.
4. `access.server.js:149-172` formats the instant through `Intl.DateTimeFormat` in that zone, returning IST wall-clock.
5. At 02:27 UTC, `now.minutes = 477`, `at = 480` → fires at 08:00 IST ±5 min. Correct.
6. `last_delivered_on` is the **IST** calendar day; `today.js:48` and `reminders.js:54` resolve "today" through the same function, so screen and dispatcher agree.

**Verdict: correct.** The system never converts wall-clock to a UTC instant — it compares local to local throughout. The only exposure is the `|| "UTC"` fallback for an unset timezone, which onboarding avoids in practice.

Also verified correct: monthly short-month clamping (the 31st fires on 28 Feb, doesn't vanish or spill to 1 March), Sunday=0 consistently across picker and server, DST-proof recurrence arithmetic, same-day dispatch idempotency, acknowledging today doesn't end the series, server-side check-in double-submit enforcement, and the AI reminder parser never writing without a confirmation step.

---

## Part B — Content features · 1 Critical

### B1 · CRITICAL · The Companion reads the patient memories the family hid from them [CODE, verified]

**`src/lib/fns/companion.js:33` and `:60`**

Every other memory query in the codebase excludes caregiver-only memories. The Companion — **the one feature that speaks directly to the patient** — does not.

I verified this against the source rather than taking the agent's word:

```js
// memories.js:67 — the codebase's own stated intent
// "A caregiver-only memory is not part of the patient's world at all."
if (access.role === "patient") filter.visibility = { $ne: "caregiver" };

// today.js:64
{ care_space_id, archived: { $ne: true }, visibility: { $ne: "caregiver" } }

// companion.js:60 — no visibility filter at all
{ care_space_id: access.space.id, archived: { $ne: true } }
```

The memory-form UI promises the caregiver: *"Off keeps it for caregivers only"* (`MemoryFormDialog.jsx:217`). That promise is broken by the Companion on two paths — it grounds answers in hidden memories, and `getCompanion:40-45` offers a hidden memory's **title as a suggested prompt button** on the patient's screen. Live inspection of `/patient/companion` confirms memory titles do render as prompt buttons.

Caregiver-only is where a family records a bereavement they have decided not to re-tell, a diagnosis, or a family conflict. **You cannot un-tell a person with dementia that their spouse died.**

**Fix — two lines:**
```js
// companion.js:33 and companion.js:60
{ care_space_id: access.space.id, archived: { $ne: true }, visibility: { $ne: "caregiver" } }
```

**Verification.** Create a caregiver-only memory with a distinctive token, then ask the Companion about it. It must not appear in the answer or in the prompt buttons.

---

### B2–B15 · Content findings

| # | Sev | File:line | Bug | Fix |
| --- | --- | --- | --- | --- |
| B2 | High | `access.js:872` vs `memories.index.jsx:41` | **Every photo in the library disappears at 31 memories.** `getMediaUrls` validates `.max(30)`; the grid sends one cover id per memory for up to 60. Zod rejects the whole request, `useMediaUrls.js:16` swallows it (`return data \|\| {}`), grid renders placeholders. No error | Chunk ids into batches of 30 in `useMediaUrls` |
| B3 | High | `memories.js:129` | Same cap on the detail page — a memory with 31+ photos shows **none** | Same chunking fix |
| B4 | High | `MemoryFormDialog.jsx:122-128` | Successful uploads are thrown away on one failure. `prepared` is only committed at line 128; photo 9 of 10 failing discards the 8 already in storage. Toast says "That photograph" (singular) and never names which | Commit per-file inside the loop |
| B5 | High | `MemoryFormDialog.jsx:377` vs `memories.js:21` | File input is `multiple` with no cap; `createMemory` validates `.max(12)`. Pick 20 photos → all 20 upload over mobile data → **Save fails** with a raw Zod message and no way forward | Slice to 12 in `handleFiles` and say so |
| B6 | High | `imageCompression.js:10-11` | **iPhone HEIC photos upload unviewable.** `createImageBitmap().catch(() => null)` → returns the original; browsers that can't decode HEIC upload the `.heic` verbatim, later rendered in an `<img>` that fails. The memory keeps a cover nobody can ever see | Reject undecodable files with a clear message, or decode via `heic2any` |
| B7 | High | `imageCompression.js:8, 11, 14` | **EXIF GPS — the patient's home address — is uploaded intact. PROVEN LIVE, see below.** Canvas re-encode does strip metadata, but all three early returns hand back the untouched original: GIFs, undecodable files, and the common case: any photo under 1800px **and** under 600 KB | Drop the `file.size < 600_000` shortcut; always round-trip through canvas to strip metadata |
| B8 | High | `export-build.server.js:75-76` | A family's "complete record" export **silently omits memory #501 and asset #801**. `has_more`/`next_cursor` never read; the bundle's own `warnings` array is used only for unreadable media | Loop on `next_cursor`; at minimum warn when `has_more` |
| B9 | High | `moments.js:42-46` | **A photo the caregiver deleted comes back as the patient's Moments cover.** The only asset query in the codebase missing `archived: { $ne: true }`. `access.js:877` then mints a working signed URL for it | Add the archived guard in both places |
| B10 | High | `memories.js:82` | Library capped at **60 with no "load more" and no cursor** — memory #61 is unreachable forever, in a product whose premise is a lifetime library. Line 70 shows `count()` with no filters, so the header reads "212 memories" above a grid of 60 | Return `next_cursor`; scope the count to the same filter |
| B11 | High | `moments.js:6,33,38,75` | Moments capped at 12, and `moment_excluded` is filtered **after** the 200-row fetch so excluded memories consume slots. With a deterministic sort the patient sees **the same 12 every day**; memories 13+ never appear | Rotate by `dayHash` as `today.js:94` does; push the exclusion into the query |
| B12 | High | `today.js:65, 94` | Memory-of-the-day indexes positionally into a 60-row list, so the 61st-oldest memory can never be chosen — and adding one memory reshuffles the mapping for every future date | Select `dayHash % total` against a count |
| B13 | High | `contribute/index.jsx:50-56` | **A contributor's submitted stories appear to have vanished.** No `isError` branch — a failed fetch falls through to "Nothing shared yet" | Copy the retry pattern from `patient/memories.index.jsx:103` |
| B14 | High | `caregiver/memories.index.jsx:36,122` | Same false empty state, higher stakes: a fetch failure says **"The library is empty"** and offers "Add the first memory" — inviting a duplicate of a library that is full | Add an `isError` branch |
| B15 | High | `StorySubmissionRow.jsx:6,8` | **Dead end: a returned story cannot be resubmitted.** `returned`/`rejected` render as a status pill and the reviewer's note — no edit, no resend. There is no `updateStory` server function at all. A reviewer asking "please add the year" forces the relative to retype the whole story | Add `updateStory` resetting a returned story to `needs_review`, plus an edit action |

| # | Sev | File:line | Bug | Fix |
| --- | --- | --- | --- | --- |
| B16 | Medium | `stories.js:207-219` | The contributor is **never told the outcome**. `createStory` notifies reviewers twice; `reviewStory` sends nothing on approve, return or reject | `notifyPerson` the contributor in both branches |
| B17 | Medium | `caregiver/review.jsx:47-57` | Any error renders "You cannot review stories — ask the owner for it". The caregiver who holds the permission goes and bothers the owner | Branch on `error.status === 403` first |
| B18 | Medium | `memories.$memoryId.jsx:49` | `if (isLoading \|\| !data)` → a failed fetch leaves **a spinner that never resolves** | Add an `isError` branch |
| B19 | Medium | `caregiver/search.jsx:40` | No `isError` — a failed search renders "nothing matched", so the caregiver concludes the memory isn't there | Add an `isError` branch |
| B20 | Medium | `patient/companion.jsx:26-28` | Hitting the hourly limit is **rendered as an answer**: the patient sees "Let's take a short break" followed by "I couldn't find anything about that in your memories." The app explains a rate limit as memory loss | Branch on `exchange.limited` |
| B21 | Medium | `companion.js:103-117` | **An AI-gateway outage locks the patient out for an hour.** The `AIJob` row is reserved *before* the call and counts even when the call throws. Twelve retries take seconds | Delete or mark-failed the reserved row on throw; exclude failures from the count |
| B22 | Medium | `companion-call.js:108-116` | **Orphaned `AgentSession` rows.** Only `endCompanionCall` closes a session; a closed tab leaves it `in_progress` forever. No reaper, no TTL — cost reporting drifts permanently upward | Record `expires_at` (already returned at line 147); `sendBeacon` on `pagehide` |
| B23 | Medium | `companion-call.js:94-116` | `startCompanionCall` has **no rate limit at all**, unlike the written Companion's 12/hour. Repeated taps open unbounded WebRTC sessions and unbounded credit spend | Apply the same hourly guard |
| B24 | Medium | `suggestions.js:63-66` | `ownedMemory` never checks `archived`. A suggestion on a since-archived memory can still be applied — and `applySuggestion:250` will create a live **daily reminder** from content the family removed | Reject archived in `ownedMemory`; exclude from `listSuggestions` |
| B25 | Medium | `suggestions.js:221-223` | Accepted tags are written to `memory.tags` but `ensureTags` is never called, so no `Tag` row exists. The tag never appears as a filter chip — the caregiver can't find what they just tagged | Call `ensureTags` after the update |
| B26 | Medium | `useMediaUrls.js:14` | Signed URLs last 1800 s; `staleTime` is 25 min with **no `refetchInterval`**, and `staleTime` alone doesn't refetch on a timer. A Moments slideshow left running silently loses all its photos ~30 min in | Add `refetchInterval: 20 * 60 * 1000` |
| B27 | Medium | `MemoryFormDialog.jsx:422` | Cancel is disabled only on `mutation.isPending`, not `uploading`. Cancelling mid-upload still lands the files in private storage with **no `MemoryAsset` row** — orphaned, unreferenced, unreclaimable | Add `\|\| uploading`; hold an `AbortController` |
| B28 | Medium | `search.js:15` | `.min(2)` rejects a one-character query. **A single Devanagari character is frequently a whole word** — directly undercuts the Hindi/Marathi offering. Confirmed live: typing `a` or `(` shows only "Type at least two letters" | Lower to `.min(1)` |
| B29 | Low | `search.js:6,92` | 8 results per group, no cursor, no total, no "see all". Result 9 is unreachable with no hint of truncation | Return `has_more`; link to the filtered library |
| B30 | Low | `MemoryFormDialog.jsx:126` | `URL.createObjectURL` never paired with `revokeObjectURL` — each preview leaks for the page's lifetime. Noticeable on a low-memory tablet | Revoke in a cleanup effect |

### Silent truncation — the systemic pattern

Twelve list surfaces truncate with no pagination and no indication. This is one defect class, not twelve:

| Surface | Cap | Behaviour |
| --- | --- | --- |
| Memory library | 60 | Silent. Header shows an **unfiltered** count, so the number visibly exceeds the grid |
| Library cover photos | 600, unsorted | Silent — memories past asset 600 show placeholders |
| Memory detail assets | 40 | Silent; also exceeds the 30-id signing cap → **all** photos vanish past 30 |
| Tag filter chips | 300 | Silent |
| Patient Moments | 200 fetched → **12 shown** | Silent; exclusions filtered after the limit |
| Moments cover assets | 400, unsorted, **archived not excluded** | Silent — see B9 |
| Today / dashboard assets | 400 | Silent |
| Memory-of-the-day pool | 60 / 24 | Rotation can only ever reach these |
| Global search, per group | 8 | Silent, no count, no "see all" |
| Duplicate-check scan | 200 | Silent |
| **Archived screen** | 100 per type | Silent — **a memory archived long ago becomes unrestorable from the UI** |
| **Export bundle** | 500 memories / 800 assets | **Silent, with no warning in the bundle** |
| Signed URLs per request | 30 | Hard cap — **callers exceed it and get zero URLs back** (B2, B3) |

Two of these are data-integrity issues rather than display issues: the export silently omits records from a document a family may rely on legally, and the archived screen makes old records permanently unrestorable.

### Verified correct in the content domain

- **Delete is soft everywhere** — nothing calls hard `delete` on a `Memory` or `MemoryAsset`.
- **Restore is precise** — `archived_with_parent` means restore brings back exactly the assets archived with the memory, never one removed individually earlier.
- **Archived memories are excluded** from search, library, Today, Moments, narration and the written Companion. Only the two asset-level filters leak (B9).
- **`escapeRegex` is correct** — verified **live**: `.*` returns "Nothing matches that" rather than matching everything, and `(` doesn't 500.
- **Search matches all five claimed fields**, unanchored (so prefixes work) and case-insensitive. Verified live: `Whitby`, `whitby` and `Whit` all return the same two memories.
- **A suggestion cannot be accepted twice** (409 on any non-`proposed` status), and suggestions never overwrite existing values — place and date apply only where absent, tags and people append after dedupe.
- **The `created_by_id` repair flagged in `FEATURE_AUDIT.md` is real and complete** — declared at `Memory.jsonc:64`, written at `memories.js:182` and `stories.js:246`, read at `memories.js:136,603`. **But legacy memories remain permanently un-transcribable by the patient**, since an absent field fails the equality check. A backfill is the only recovery.
- **No orphaned `MemoryAsset` rows are possible** — rows are created only after upload resolves. The leak runs the other way (B27: orphaned files with no row).
- **The Companion refuses to be ungrounded** — a model `grounded: true` is not trusted unless `sources` names a real memory; memories are fenced in `<memory>` delimiters with explicit untrusted-data instructions. This part was done carefully, which makes B1 the more surprising.
- **Zero-memory cases are handled** everywhere — no crash on an empty care space.
- **Three screens already have the right error pattern** to copy from: `patient/memories.index.jsx:103`, `patient/moments.jsx:38`, `patient/people.jsx:17`.

---

## Part C — The error-state defect class

Eleven findings above (A8, A11, A12, B13, B14, B17, B18, B19 and more) are the same mistake repeated. It deserves naming because it is one fix applied eleven times.

**The pattern:** `if (isLoading || !data) return <Skeleton/>` — with no `isError` branch. Consequences, in increasing order of harm:

| Rendered | Reality | Harm |
| --- | --- | --- |
| Skeletons, forever | Request failed | Caregiver waits indefinitely |
| "The library is empty" | Request failed | Caregiver re-adds memories that already exist |
| "No check-ins yet" | Request failed | Caregiver believes the patient didn't check in |
| **"You cannot see check-ins — that is a separate permission"** | Request failed | Caregiver is told they lack a permission they hold, and goes to bother the owner |

The last is the worst: a transient 500 is reported to the user as an authorization decision.

**One fix, applied everywhere:** destructure `isError` and `refetch`, render an error block with a retry, and branch on `error.status === 403` before showing any permission copy. `today.jsx:105-121` already does this correctly — use it as the reference.

---

## Part D — Language: move to Settings, and translate the whole app

This covers your specific request. **Three claims in my earlier reply were wrong and are corrected here** — the correct versions are what a developer should work from.

### D0 · Corrections to what I told you earlier

| I said | Actually |
| --- | --- |
| "156 en / 155 hi / 155 mr — one key is missing from each translation" | **155 / 155 / 155, perfectly symmetric.** No missing key. My number came from a naive `grep` over the file (which yields 250); evaluating the real object gives 155 each. No locale gap exists |
| "`i18nextLng` suggests i18next is half-installed — finish that migration" | **There is no i18next.** Not in `package.json`, not in `src/`, not anywhere in `node_modules` — I verified this directly. `localStorage['i18nextLng']` is injected from **outside the app bundle** (Base44 platform scripts or a browser extension on the test profile). The app's own store is `localStorage["demean-language"]`. **App code must not read or write `i18nextLng`** — it is not a foothold, it is someone else's key |
| "`preferred_name` isn't required in onboarding" (also in `AUDIT-2026-12-06.md` U1) | **It is required, on both client and server** — `OnboardingForm.jsx:67` guards it, `access.js:106` and `:223` both validate `z.string().min(1).max(60)`. No write path can store an empty value. The root cause is something else, and is still open — see D5 |

### D1 · Current state [LIVE + CODE]

| Fact | Evidence |
| --- | --- |
| The dictionary is **hand-rolled** | `src/lib/language.jsx` — a base object plus `Object.assign` blocks. 155 keys per locale, symmetric |
| `t()` degrades safely | `language.jsx:48` — `words[language][key] \|\| words.en[key] \|\| key`. A locale gap falls back to **English**, never a raw key |
| All 116 `t("…")` call sites resolve | Cross-checked against the dictionary: **zero unknown keys**. 39 dictionary keys are dead (never called) |
| The picker renders in **two places only** | `AppShell.jsx:94` and `PatientShell.jsx:47` — the sidebar / hamburger, exactly as you said |
| **27 of 38 routes are 0% translated** | See D3 |
| Non-`ui/` components: **469 English strings vs 53 `t()` calls** | The English lives in components, not route files — which is why patient routes look translated and aren't |
| Some server-returned English **cannot be translated client-side at all** | ~40 sites, see D4 |

### D2 · One real latent bug in the current implementation

**`AppShell.jsx:41`** is a hand-maintained English→key map keyed on the label string from `navItemsFor` (`:14-37`). Adding a nav item without adding a `labels` entry calls `t(undefined)`, which returns `undefined`, which React renders as nothing — **an icon with no label at all**, silently. That is the realistic regression, and it will happen the next time someone adds a nav item.

**`language.jsx:38`** initialises to `"en"` and reads the stored preference in an effect, so **every page load flashes English** before the chosen script appears. On a slow device a dementia patient watches the UI change language under them.

**`language.jsx:48`** has no interpolation. `t(key, params)` with `{{name}}` substitution is a prerequisite for moving any server prose, because those strings carry counts and dates.

### D3 · Per-screen coverage, worst first

Method: per route, count JSX text nodes, string-literal props (`placeholder`, `title`, `aria-label`, `alt`, `label`), and `toast`/`setError` literals, versus `t(` calls — then recursively resolve `@/components/*` imports (depth 2, `ui/` excluded) and add their counts. Without the component resolution the patient routes falsely read 100%. These are **lower bounds**: the method misses multi-line JSX text and template literals.

| Route | total EN | total t() | % |
| --- | --- | --- | --- |
| caregiver/memories.$memoryId | 82 | 0 | **0%** |
| caregiver/priority | 60 | 0 | **0%** |
| caregiver/memories.index | 41 | 0 | **0%** |
| caregiver/settings | 41 | 0 | **0%** |
| **patient/voice-checkin** | 32 | 0 | **0%** |
| **patient/memories.new** | 30 | 0 | **0%** |
| caregiver/routines | 29 | 0 | **0%** |
| caregiver/voice-checkins | 25 | 0 | **0%** |
| onboarding | 25 | 0 | **0%** |
| caregiver/review | 24 | 0 | **0%** |
| caregiver/permissions | 19 | 0 | **0%** |
| caregiver/invitations | 18 | 0 | **0%** |
| **patient/memories.$memoryId** | 18 | 0 | **0%** |
| admin/erasure | 16 | 0 | **0%** |
| contribute/index | 16 | 0 | **0%** |
| caregiver/archived | 14 | 0 | **0%** |
| caregiver/engagement | 11 | 0 | **0%** |
| accept-invitation | 10 | 0 | **0%** |
| caregiver/trends | 9 | 0 | **0%** |
| admin/{provisioning,users,activity,platform}, admin, caregiver/activity, caregiver/checkins, contribute | 5–6 each | 0 | **0%** |
| data | 53 | 4 | 7% |
| caregiver/dashboard | 78 | 11 | 12% |
| caregiver/reminders | 55 | 9 | 14% |
| patient (shell) | 15 | 3 | 17% |
| patient/companion | 7 | 13 | 65% |
| patient/today | 11 | 63 | 85% |
| caregiver/search, patient/memories.index, patient/moments, patient/people | 0 | 5–14 | **100%** |

**Three patient-facing screens are at 0%**: `patient/voice-checkin`, `patient/memories.new`, `patient/memories.$memoryId`. Those are the priority — a patient sees them.

Worst single components: `MemoryFormDialog.jsx` (32/0), `ReminderDialog.jsx` (29/0), `VoiceCheckInFlow.jsx` (22/0), `OnboardingForm.jsx` (21/0), `CareSpaceSettings.jsx` (15/0). Even the shells have untranslated a11y strings — `AppShell.jsx:81` "Skip to main content", `:44` `aria-label="Care space sections"`.

### D4 · Server-composed English — the structural blocker

~40 sites return finished English sentences from server functions. **No amount of client-side extraction fixes these.** The significant groups:

| Where | Examples |
| --- | --- |
| `today.js:8-10` | "Good morning" / "Good afternoon" / "Good evening" |
| `today.js:104`, `:202` | the `"there"` and `"Care space"` fallbacks |
| `engagement.js:43-93` | the whole narrative: `"${who} completed N check-ins this week, the same as the week before."`, `"N requests for a hand are still open."`, `"N routines have not been marked complete yet today."` |
| `insights.js:104-302` | "Recently added: …", "Past their date: …", "Never marked done since being added: …", "Several reminders share the same hour: …" |
| `trends.js:78-93` | `"Daily check-in · ${mood \|\| "not said"}"`, "Spoken chat with the companion", "A routine", "A memory" |
| `search.js:34-82` | the result group labels "Memories"/"Reminders"/"Routines"/"People", "No date recorded" |
| `access.js` | "Family member", "Member", "Patient", "Care space", "Former member" |
| `erasure.js:114-189` | the entire deletion report — "Deleted: …", "Kept: …", "Not deleted: …" |
| notifications | `access.js:621,732,503`, `stories.js:123`, `push.js:62` — "You have an invitation on Demean", "Access removed", etc. |
| **the whole Activity log** | audit summaries at `access.js:214,251,286,949`, `priority.js:129-240`, `exports.js:72-122`, `erasure.js:249-286`, `admin.js:67`, `moments.js:112-115`, `suggestions.js:199` — **English-only, always** |
| **~90 `fail(…)` messages** | every user-visible server error sentence across `src/lib/fns/*` |

The engagement/insight narratives and the audit log are the hard ones: they interpolate counts and dates, so they need **keyed messages with parameters**, not dictionary lookups. That is why `t(key, params)` (D2) comes first.

### D5 · The "Good evening, there." bug — root cause still open [LIVE]

My earlier explanation was wrong, and so was the agent's replacement. Here is what is actually established, measured in one session minutes apart on the same care space:

```
/patient/today      <h1> = "Good evening, there."      ← today.js:104  profile?.preferred_name || "there"
/caregiver/dashboard <h1> = "Margaret's day"           ← today.js:206  profile?.preferred_name || "your person"
/caregiver/profile   renders the profile form normally
```

Both read the **same** `db.PatientProfile.filter({ care_space_id: access.space.id })` (lines 68 and 173, identical call shape, both plain-array form) and both index `[0]`. The caregiver path resolves `"Margaret"`; the patient path falls through to `"there"`.

So the proposed causes are both **ruled out**: it is not an onboarding gap (the field is required and validated twice), and it is not a missing `PatientProfile` row (the caregiver path reads it and the profile page renders it).

I could not resolve this by reading code and I am not going to guess. **Diagnostic for whoever picks this up** — add one line of logging to each handler and compare:

```js
// today.js, both getToday and getCaregiverDashboard, before the return
console.log(JSON.stringify({ fn, space: access.space.id, role: access.role,
                             count: profiles.length, name: profiles[0]?.preferred_name }));
```

If `space` differs, the patient path is resolving a different care space. If `count` is 0 only in `getToday`, it is a read/permission difference. Either way, the fix is the same regardless of cause and should ship now:

**Stop masking the gap.** `|| "there"` turns a data problem into a patient reading an impersonal greeting forever. Return a `needs_setup` flag when no profile resolves, show the caregiver a "finish setting up" prompt, and render `"Good evening."` with no name rather than a fake one.

### D6 · Recommendation: keep the hand-rolled dictionary

Do **not** adopt i18next. It would buy plural rules, ICU interpolation and lazy namespaces — but the bottleneck is that ~470 component strings and ~40 server sentences were never keyed, and i18next translates none of them. The swap costs 1.5–2 days (provider rewrite, SSR hydration of the detected language) and changes zero user-visible text.

If the goal is JSON files non-engineers can edit, split the dictionary into `src/locales/{en,hi,mr}.json` — 2 hours, no library. Revisit i18next only if a fourth language with different plural rules lands.

### D7 · Translation quality — this needs a native speaker, not more extraction

The 155 keys that **do** exist contain real errors:

| Locale | Problem |
| --- | --- |
| **mr** | `reminders: "आठवणी"` literally means **memories**. `memories: "माझ्या आठवणी"` = "my memories". `caregiverMemories: "आठवणी"` — the same string again. So the sidebar shows *माझ्या आठवणी* and *आठवणी* as two different destinations, and the search group header "Memories" renders identical to the Reminders nav item. Marathi for reminder is **स्मरणपत्रे** |
| **mr** | Nav says `आठवणी` but every body string uses स्मरणपत्र (`newReminder: "नवीन स्मरणपत्र"`). **The nav label and the page it opens use different words for the same thing** |
| **hi** | `reminders: "याद दिलाएँ"` is an **imperative verb** ("remind me!"), not a noun — a nav label phrased as a command. Body text correctly uses the noun अनुस्मारक. Same nav↔body split |
| **hi/mr** | `hi.checkins = "हालचाल"` vs `mr.activity = "हालचाली"` — **the same word means "Check-ins" in Hindi and "Activity" in Marathi.** A bilingual family will read one of them wrong |
| **mr/hi** | `space: "काळजीचे ठिकाण"` / `"देखभाल स्थान"` — literally "place of care", reads as a **physical care home**, not an account. Actively confusing for this audience |
| **mr** | `access: "माणसे आणि प्रवेश"` — प्रवेश reads as "entry/admission", not "permissions" |

### D8 · Plan

**Move the selector out of the shells — 4.5 hours.** Both target surfaces already exist.

| # | Step | Files | Effort |
| --- | --- | --- | --- |
| 1 | Add a `<LanguageSelect />` row to caregiver settings. Needs a new **personal** section — the existing `CareSpaceSettings` is owner-only and space-scoped, but language is per-person | `caregiver/settings.jsx`, `settings/CareSpaceSettings.jsx` | 2 h |
| 2 | Add it to the patient display-preferences sheet — the only patient-facing settings surface, already reachable from the patient header | `patient/PatientDisplaySettings.jsx` | 1 h |
| 3 | Delete `<LanguageSelect sidebar />` from `AppShell.jsx:94` and `PatientShell.jsx:47`; drop the `sidebar` prop | both shells | 1 h |
| 4 | Verify the new section renders for **non-owner** caregivers — today that settings page is entirely owner-gated | `caregiver/settings.jsx` | 0.5 h |

While you are there, fold in U5 and U7 from `AUDIT-2026-12-06.md`: move the notification panel and text-size control into the same settings surface. Same files, same sitting.

**Full translation — ~18–20 engineer-days**, ordered by patient exposure:

| # | Work | Effort |
| --- | --- | --- |
| 5 | `t(key, params)` interpolation + split dictionary to `src/locales/*.json` | 3 h |
| 6 | **Patient-facing components still at 0%** — `VoiceCheckInFlow`, `PatientVoiceRecorder`, `MemoryNarrator`, `VoiceQuestionInput`, `PatientDisplaySettings`, `memories.new`, `memories.$memoryId` (~90 strings) | 2 d |
| 7 | **Server prose → keys** — `today.js`, `engagement.js`, `trends.js`, `insights.js`, `search.js` return `{key, params}`; render through `t()` | 3 d |
| 8 | **Error messages** — give every `fail(status, message)` a stable `code`, map codes→keys client-side, keep English as the dev fallback. ~90 sites, mechanical | 2 d |
| 9 | Caregiver dialogs — `MemoryFormDialog`, `ReminderDialog`, `NaturalReminderDialog`, `RoutineDialog`, `PriorityDialog`, `StoryForm` (~110 strings) | 2 d |
| 10 | Onboarding + invitations + permissions — the first-run experience | 1.5 d |
| 11 | Remaining caregiver screens (~200 strings) | 3 d |
| 12 | Audit-log descriptions — derive keys from the `action` field plus params | 1 d |
| 13 | a11y strings in both shells; **localise dates** — currently hardcoded English, "Sunday, 6 December 2026" under a Marathi UI | 1 d |
| 14 | Admin screens (33 strings). English-only is defensible here — do last, or never | 0.5 d |
| 15 | **Native-speaker review of hi and mr**, starting with D7 | 1 d |
| 16 | **CI check**: fail the build on any `t("…")` key absent from `en`, and on key-set asymmetry between locales. 15 lines | 2 h |

Steps 1–4 plus 16 (**1.5 days**) relocate the selector and stop regressions. **Do not remove the "other content remains in English" apology until steps 7 and 8 land** — before that, it is still telling the truth.

---

## Part E — Onboarding, access and admin

### E1 · HIGH · Root cause of the duplicated care-circle member [CODE]

**`access.js:683-687` → `:698`**

`acceptInvitation` dedupes on `Member.filter({care_space_id, user_id, status: "active"})`. A pre-existing row that is `revoked`, `pending`, or carries an empty `user_id` does not match — so `Member.create` mints **a second row for the same person in the same space**. `createInvitation`'s guard at `:587` has the same active-only shape, so the re-invite is permitted in the first place.

**Trigger:** owner revokes a caregiver (`:486` sets `status: "revoked"`), re-invites the same email, invitee accepts.

**Fix.** Dedupe on `{care_space_id, user_id}` with **no status filter**; if a row exists, `Member.update` it back to `active` with the new role and recreate grants rather than creating. Same change at `:587`.

### E2 · HIGH · The duplicate is invisible to the owner [CODE]

**`access.js:333`, `permissions.jsx:83`, `MemberCard.jsx:167`**

`listMembers` returns every row regardless of `status`; the page filters only `role !== "patient"`; `MemberCard` badges `pending` but has **no branch for `revoked`**. So a revoked member renders as a normal active member card. Combined with E1, one person shows twice with two role labels and the owner cannot tell which is live. This is what I saw on the live dashboard.

**Fix.** Filter `status !== "revoked"` in `listMembers`, and give `MemberCard` a visible revoked state.

### E3 · HIGH · `createCareSpace` has no transaction and no rollback [CODE]

**`access.js:129-162`**

Five sequential writes — `CareSpace` → `PatientProfile` → `Member` → `ConsentRecord` → optional patient `Member` — with no transaction, no rollback, no idempotency key. A failure after `CareSpace.create` but before `Member.create` leaves an orphan space and profile with **no membership**: `loadAccess` returns null, `onboarding.jsx:16-22` bounces the user back to onboarding, and they create a *second* space. The orphan is invisible to every screen and to the admin counts.

**Fix.** Create `Member` immediately after `CareSpace`; wrap the rest in a try/catch that deletes the space on failure; make the handler idempotent on `(user_id, space_name)`.

### E4 · HIGH · The invitation notification is a dead end [CODE]

**`access.js:628` + `accept-invitation.jsx:72-78`**

The in-app notification links to `/accept-invitation` **with no `token`** — deliberately, per the comment at `:617-619`. The invitee taps their notification and lands on an "Invitation needed" panel with **no button, no link, nothing**. The only working link is the raw token returned to the *owner*, which the owner must relay by hand.

**Fix.** Either carry a one-time link in the notification, or make the no-token state list the user's pending invitations (matched on `user.email`) with an Accept button.

### E5–E10

| # | Sev | File:line | Bug | Fix |
| --- | --- | --- | --- | --- |
| E5 | Medium | `accept-invitation.jsx:21,25-26` | **No retry on a failed acceptance.** `started.current` is latched so the effect never re-runs; the only action is "Back to the start". For the transient "This invitation was just used" race (`access.js:695`) the user is permanently stuck even though a reload would succeed — and `/` then sends a user with no membership to `/onboarding`, where they create **their own care space**. The recovery path produces the wrong outcome | Add "Try again" resetting `started.current`; auto-retry once on 409 |
| E6 | Medium | `priority.js:12-19` | **Legacy quadrant mapping is wrong.** `quadrantFor` maps `level: "normal"` — the dialog's own default — and `"low"` to `{urgent: false, important: false}`, the **"Neither urgent nor important"** quadrant. So on first load after the schema change the caregiver's entire backlog appears in the dismissive quadrant and must be re-sorted by hand | Map legacy `"normal"` → `{urgent: false, important: true}`, or show legacy items in an "Unsorted" tray until a human places them |
| E7 | Medium | `access.server.js:25` | `loadAccess`'s pending-seat activation filters `{email, status: "pending"}` with **no `care_space_id` and no role check**, then takes `seats[0]`. A person pending in two spaces is dropped into whichever row the backend returns first, with that row's role. The audit entry hardcodes `actor_role: "patient"` (`:38`) regardless, so the Activity log misattributes the join | Scope the claim to a space, prefer `role: "patient"`, log `seat.role` |
| E8 | Medium | `exports.js:36-124` | The export is built **synchronously inside the request**. If the Worker times out the record stays `status: "preparing"` **forever** — there is no `cancelExport` and no reaper. The UI's only guidance is "Please keep this page open." The stall is at least surfaced and a new request is allowed after `STALL_MS`, so the user isn't hard-blocked, but a non-terminal row accumulates with no way to clear it | Add `cancelExport`; mark a stalled record `failed` on the next `listExports` |
| E9 | Medium | `engagement.js:54` | `unmarkedToday = Math.max(0, routines.length - doneToday - snoozedToday)`, where the counts come from `RoutineLog` filtered by date only — **not joined to the active routine set**. Logs for archived or paused routines, or two logs for one routine (see A16), over-subtract, and `Math.max(0, …)` then reports **"0 routines have not been marked complete yet today"** while several are outstanding. The caregiver reads that as "all done" | Count distinct ids: `routines.filter(r => !loggedIds.has(r.id)).length` |
| E10 | Medium | `exports.js:48-53` | The "already preparing" guard filters on `requested_by_user_id`, so **two different caregivers** can each build a full archive of the same space concurrently — two simultaneous full-media zips in one Worker | Scope the guard to `care_space_id` only |
| E11 | Low | `engagement.js:57-98` | Dismissing every observation renders the same empty state as "nothing has happened", with no "show dismissed" control. The caregiver cannot get them back | Add a dismissed count and a toggle |
| E12 | Low | `erasure.js:267-289` | Progress **is** visible (contrary to my earlier assumption). The real gap: once an admin moves the request to a review state, `cancelErasure` stops working and the only guidance is "Contact the administrator reviewing it" — with no contact detail and no in-app channel | Surface the reviewing admin, or an in-app thread on the request |

### Checked and clear

- **No divide-by-zero** in `trends.js` or `engagement.js` — there is no division operator in either file; every figure is a count.
- `trends.js:102` `has_any` correctly guards the all-zero case. `TrendChart.jsx:24` does `[...weeks].reverse()`, so the oldest week is leftmost — no reversed-axis bug, and six buckets always exist so there is no single-point degenerate render.
- `ExportRow.jsx:74-76` does render the `stalled` branch.
- Onboarding **cannot** be exited half-finished through the form — every field is guarded client-side and validated server-side.
- `ErasureSection` is correctly passed `role`, so the owner's scope chooser is blocked as intended and the owner never hits the dead-end error at `erasure.js:214`.
- Every paged `PatientProfile.filter(q, {limit:1})` call site correctly uses `.items?.[0]` — `trends.js:41`, `engagement.js:34`, `moments.js:35`, `export-build.server.js:82`, `context.js:33`, `erasure.js:226`. I checked this specifically because mixing the array and page forms would have been an easy systemic bug. It isn't one.

### One open item that needs a database read, not more code reading

No code path produces an **owner** row and a **caregiver** row for one `user_id` in the **same** `care_space_id` — `createCareSpace:144` is the only owner-row writer and always creates a fresh space. Run this to close it:

```
Member.filter({ user_id: "<the duplicated user>" })
```

- **Different `care_space_id`** → no bad write; `listMemberships` is surfacing two spaces' roles in one list and the care-circle view is mixing spaces. UI fix only.
- **Same space, one row not `active`** → E1 confirmed; apply its fix.
- **Same space, both `active`** → an unidentified writer; escalate with both row IDs and `created_date`s.

---

## Part F — Revised priority across both documents

Merging this with `AUDIT-2026-12-06.md`. **Do these before any real patient uses the app:**

| Order | Item | Doc | Why first |
| --- | --- | --- | --- |
| 1 | Companion visibility filter — two lines | B1 | Irreversible harm. Cheapest Critical to fix in the whole audit |
| 2 | `last_delivered_on` gated on `sent > 0` | A1 | Root cause of the silent-miss cluster |
| 3 | Catch-up dispatch window | A5 | Also fixes A3 snooze and A14 DST |
| 4 | Quiet hours must not swallow medication | A2 | Evening doses |
| 5 | No acknowledging a future dose | A4 | Cancels the reminder outright |
| 6 | `?access_token=` session overwrite | S1 | Confirmed live account takeover |
| 7 | Invitation grant clamping | S2 | Privilege escalation to full export |
| 8 | `getMediaUrls` permission + archived + visibility | S3 / B9 | "Deleted" photos still served |
| 9 | Chunk media-URL ids | B2 | Every photo vanishes at 31 memories |
| 10 | EXIF GPS stripping | B7 | Patient's home address in photo metadata |
| 11 | Global 401 handler | S4 | Confirmed live silent failure |
| 12 | `isError` branches — the eleven sites | Part C | One pattern, eleven files |
| 13 | Patient greeted as "there" | U1 | Core product promise |
| 14 | Checkbox labels + 44 px targets | U3 | Accessibility floor |

Everything else moves to the sprint plan in `AUDIT-2026-12-06.md` Part 4.

**The test harness (Sprint 4, item 31) matters more now than it did this morning.** This document adds 59 findings to the 30 fixes already planned. Landing ~89 changes against 5 unit tests that nothing runs will regress something. Add `"test": "node --test tests/*.test.js"` to `package.json`, wire it to CI, then one integration test per Critical written before the fix.

---

## Method and limits

- The first pass (6 Dec) was read-only. The second pass (7 Dec) wrote to the care space with your authorisation; everything it created or changed is listed in the write-path section, **including one real memory I overwrote by mistake**.
- Nothing was written to the Base44 sandbox or the deployed app.
- Findings marked [CODE] are from the local working tree at `main` (7 files uncommitted) and have not been exploited against production. [LIVE] findings were reproduced on `demean-care-companion.base44.app`.
- The write-path flows — create/edit/delete memory, upload, reminder creation, export, erasure, Companion Q&A, voice calls — were **not** exercised live. Their findings are code-derived. Confirming them needs either your approval to write to this care space, or the synthetic accounts in Sprint 4.
- The i18n per-screen coverage inventory is still being compiled and will be appended to Part D.
