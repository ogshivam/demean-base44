# Remediation progress

## Assumptions

- Baseline lint included an unrelated untracked nested build; ignore nested dist directories without changing or deleting that project.
- U6 remains withdrawn; no Member deduplication migration will run.
- Each Part C entry tracks one error-state site; the audit says eleven but identifies ten route files.
- Physical-device delivery and separate-account role checks require environments outside this batch and will not be claimed as verified.

## Batch 1

- [x] B1  a5fbfeb  done
- [x] A1  e7dbe07  done
- [x] A5  ff4ee61  done
- [x] A3  e8afd1c  done
- [x] A2  1c95476  done
- [x] A4 3a9a15d — prevent early acknowledgement on the server and timeline
- [x] A6 9c8ddc3 — reset delivery state when schedule changes
- [x] B7 57fc506 — re-encode photos and reject unsafe inputs

## Batch 2

- [-] S1 skipped — SDK defaults paramName when undefined; a secure callback preserving platform and social sign-in requires an integration-tested platform handoff.
- [x] S2  a723ba9  reject grants the inviter lacks
- [x] S3  decfe60  authorize parent memories and exclude hidden or archived assets
- [x] S4  b175d39  expire auth cache and redirect on query or mutation 401
- [x] S5  fc2acc1  gate area layouts before loading
- [x] S7  5674e55  remove token after page hydration; initial request referrer policy remains separate
- [x] S8  76837ba  shorten signed URL and cache lifetimes
- [x] S12  c3a09bc  reject endpoints belonging to another user
- [x] S13  7e74538  attempt subscription cleanup before sign-out; offline cleanup remains best effort
- [x] S14a  7bc3ffb  require check-in view permission
- [x] S14b  01274b0  evict expired counters only; new identities are untracked while full
- [x] S14c  bea91bf  avoid blocking scheduler when client IP is unavailable
- [-] S14d skipped — Base44-managed error-capture.server.js is explicitly protected; platform fix required
- [x] S14e  c623d72  return 503 on a full page; pagination still needed to deliver beyond limit
- [x] S14f  431da24  restrict push navigation to same origin
- [x] S14g  7f170bc  restrict care-space erasure requests
- [x] S14h  e3689db  use sign-out cleanup on access-revoked screen
- [x] S14i  2596d03  expire offline copies and clear them on 401
- [x] S14j  2103337  use generic credential errors
- [x] S14k  388ef28  send absolute from_url to platform login

## Batch 3

- [x] B2  e913f85  chunk media requests
- [x] B3  e913f85  same shared hook fixes detail requests
- [x] B9  c1a61cf  exclude archived covers; signed URL check in S3
- [x] B10  bb8214c  cursor pagination and filtered counts
- [x] B11  b80106d  rotate eligible Moments; existing 200-memory query limit remains
- [x] B12  20db57a  select across eligible count; list edits can still reshuffle dates
- [x] B15  6dccc6d  edit and resubmit returned stories with ownership check
- [x] B20  fba9a7a  do not show memory absence on rate limit
- [x] B21  af00ce7  count pending and successful jobs, excluding gateway failures
- [-] B22 skipped — a sendBeacon cannot call the authenticated server function with its bearer token; needs a secure tokenized endpoint and real voice-session testing
- [x] B23  1a0c2d0  limit voice starts per user per hour; concurrent starts are not atomic
- [x] B24  bd04071  reject archived memory for listing and applying suggestions
- [x] B25  f3b6089  register accepted tags for filters
- [x] B26  914fda0  refetch URLs before their shortened expiry
- [-] B27 partial  bafc727  block dialog dismissal during upload; cancellation after upload can still leave orphan files, SDK abort/cleanup unverified
- [-] E1 skipped — reactivating a membership and replacing grants requires recoverable invitation claiming without transactions; avoid risking lost access or privilege restoration
- [x] E2  c8908ea  exclude revoked memberships and label them if supplied
- [-] E3 skipped — rollback deletes across multiple writes without transactions can erase partially established care spaces; safe idempotent recovery needs a platform-supported claim
- [-] E4 skipped — accepting pending invitations without the secret token needs a verified-email identity contract and a secure claim flow
- [x] E5  ad5d8b8  retry acceptance after transient failure
- [x] E6  4618a65  map normal legacy priorities as important
- [x] E7  73fb9da  only activate an unambiguous patient seat and log its role
- [-] E8 skipped — marking a live export failed or cancelled without coordination can race the synchronous builder and misreport its outcome; needs a cancellable job lifecycle
- [x] E9  c28ceac  count distinct active routine IDs
- [x] E10  1d46088  check all space exports; simultaneous starts remain non-atomic
- [x] E11  0c30742  show and restore dismissed observations
- [-] E12 skipped — the request does not identify a reviewing administrator or an approved in-app contact channel; exposing arbitrary account data would be unsafe
- [x] C1  aa95fbe  caregiver reminders load errors
- [x] C2  8234f1a  caregiver routines load errors
- [x] C3  b01b624  patient voice check-in load errors
- [x] C4  c140424  check-ins distinguish 403 from other failures
- [x] C5  6dbb399  caregiver voice check-in list errors
- [x] C6  0566f3e  contributor story list errors
- [x] C7  a584db1  caregiver memory list errors
- [x] C8  46e227d  story review distinguishes 403 from other failures
- [x] C9  490f2ae  caregiver memory detail load errors
- [x] C10  592cce8  caregiver search errors
- [-] C11 skipped — audit names eleven sites but enumerates ten distinct routes; no additional site identified

## Picked up after Codex ran out of credits (session 2)

- [x] A9   VoiceCheckInFlow had no onError on save/skip - patient's words lost silently
- [x] A10  answer textareas unbounded vs server max(800) - save became a silent no-op
- [x] A7   snoozed card vanished from the timeline; now rests in place + 60s refetch
- [x] A17  nudge matched the exact minute on a 30s tick; throttled tabs missed it
- [x] A18  acknowledged_today was in the payload but unchecked
- [x] A19  repeat acknowledge re-notified the family each time
- [x] A15  past-dated one-off reminders rejected in both the AI and save paths
- [x] A20  already fixed upstream (privateHelp grammar reads correctly)
- [x] A13  64949a7  optional end_date on a repeat; inclusive ceiling in occursOn,
           past/inverted end dates rejected, dialog field, AI parser, read back
           by describeRecurrence. SCHEMA CHANGE - see "Not yet pushed" below.
- [x] A16  deterministic pickRoutineLog + self-heal; write is still not atomic (no platform primitive)
- Note: A7-A20 were HIGH/MEDIUM findings that appeared in no Codex batch.

## Batch 4

- [x] D8.1  9f2bc07  add caregiver personal language preference
- [x] D8.2  0c86622  add language to patient display settings
- [x] D8.3  48fc377  remove shell selectors and sidebar styling
- [-] D8.4 partial — personal settings sit outside the owner-only branch; non-owner browser verification requires a separate caregiver account
- [x] D8.5  853d28b  split locale dictionaries and interpolate parameters
- [x] D8.6  PatientDisplaySettings + VoiceCheckInFlow translated

## Session 3 - the rest of the backlog

Verified after every item: `npm test` 30 pass / 0 fail, `npm run lint` 0 errors,
`npm run build` clean.

- [x] N1    2c41ef5  the archive button on a memory had no accessible name at
            all. It now carries a visible "Archive" label and an aria-label. A
            detector for icon-only Buttons across all of src/ comes back empty,
            so this was the only one.
- [x] A13   64949a7  a repeating reminder can have a last day (see above).
- [x] S1    7f44943  HIGH, proved live. ?access_token= in the URL was handed to
            the SDK on every route and written straight into localStorage, so a
            crafted link silently replaced the signed-in session. The parameter
            is now dropped before the SDK is asked for a token, on every path
            but the two the platform hands off to.
- [x] B22   30ca476  spoken calls nobody closed stayed "in_progress" for ever
            and counted against the hourly limit, so closing the tab twelve
            times locked the patient out of talking. They are tidied away as
            "abandoned" before anything counts them. SCHEMA CHANGE.
- [x] i18n  315c762  every patient-facing screen is translated: 74 strings over
            11 files, in all three languages. The Today greeting was English
            prose returned by the server; today.js returns a key now and the
            browser picks the words. The detector over src/routes/_authed/
            patient and src/components/patient comes back empty.
- [x] tests 59d130f  locale parity is now a test, not a grep: same keys in all
            three files, no blank values, and the same {placeholders} as
            English - so an interpolation cannot silently drop a name or a time
            in one language only. 7f44943 adds a test over the access-token
            allow-list.

### Not yet pushed to Base44

Two entity schema changes are committed to this branch but have NOT been
written to the sandbox, so they are not live:

- `base44/entities/Reminder.jsonc`     - adds `end_date` (A13)
- `base44/entities/AgentSession.jsonc` - adds the `abandoned` status (B22)

Neither is load-bearing while unpushed (4e74a5a): `end_date` is left off the
payload unless a caregiver actually sets a last day, and the "abandoned" write
is inside a `.catch`, so an app without the schema change saves reminders and
starts calls exactly as it does today. What does not work until they are
pushed is the fix itself - setting a last day, and tidying a stuck call.

Push with `npx base44@latest sandbox edit <path> --edits-json ...` then
`sandbox checkpoint`, and confirm a create carrying `end_date` succeeds before
relying on the dialog field.

The Hindi and Marathi strings added for the patient screens are machine
translations and no speaker has reviewed them. `LanguageSelect` already shows
a "partial" notice for any language but English, so nothing claims otherwise
on screen, but they should be read by someone before this is called done.

### Deliberately not converted to dictionary keys

- `engagement.js`, `trends.js`, `search.js` - caregiver analytics prose. These
  build English plural agreement on the server (was/were, has/have, is/are)
  and the hand-rolled dictionary has no plural selector. Keying them needs a
  count-aware `t()` first, and the surrounding caregiver pages are English
  throughout, so keying only the sentences inside them would read worse than
  leaving them.
- `insights.js` - the text is LLM input and LLM output. A key cannot translate
  it; the model has to be told which language to answer in, which needs the
  reader's language preference to reach the server. That is a feature, not a
  remediation.

### Still open, with reasons

- S14d  `error-capture.server.js` builds its scrubber from `Object.values(env)`,
        so DISPATCH_SECRET and VAPID_PRIVATE_JWK - which come from
        `base44:runtime` - are not redacted. NOT fixed, for two reasons. The
        file's own first line reads "Base44 managed file ... Keep it as it is;
        Base44 replaces it with newer versions", so a patch there is lost on
        the next platform update. And the exposure needs a secret to reach an
        error message: `authorizeDispatch` compares digests and returns the
        same answer for missing, absent and wrong, and `ensurePushConfig`
        throws fixed strings and hands on a normalised key, never the raw
        secret. Mitigated by construction, not by the scrubber. Worth raising
        with Base44 rather than patching here.
- E1, E3, E4, E8, E12, C11  left as Codex left them. Its reasons hold: each
        needs a platform primitive that does not exist (a recoverable
        invitation claim, a transaction, a cancellable job lifecycle) or an
        identity contract the request does not carry. A partial fix to any of
        them risks lost access or an erased care space, which is worse than
        the defect.
- B27 partial, D8.4 partial  unchanged; both need a second caregiver account
        or an SDK behaviour that could not be verified from here.

## Session 4 - consolidation of the two parallel trees

`origin/main` had diverged from this branch at `d56aaae` and gone 185 commits
its own way: 177 Base44 sandbox autocommits plus 8 real feature commits from
the Base44 builder agent working the same audit. 179 files differed. Merged
here, not force-pushed - a force-push would have deleted all of that work and
reverted the live app.

After the merge: **77 tests pass, lint 0 errors, build clean, 0 commits
behind `origin/main`.**

### Who had what

| | this branch | `origin/main` |
|---|---|---|
| reminder correctness | A7, A13, A15, A16, A17-A19 | idempotent creation, claim-token dispatch |
| security | S1 session fixation | owner-only exports, sanitised errors, push endpoint allow-list |
| companion | B1 visibility, B22 call tidy-up | retrieval engine, care profile, grounding |
| a11y | N1 | - |
| i18n | locale JSON split, patient screens | help & contacts, health, care profile keys |

### Three things the merge caught that neither tree would have found alone

1. **`origin/main` had lost the hourly cap on spoken companion calls.** It was
   present in the common ancestor and absent there - the companion refactor
   dropped it. Nothing bounded how many calls one account could open, which is
   a cost and abuse surface on a live app. Restored, together with B22.
2. **Their dispatch extraction had dropped `bypassQuietHours`.** Reminders
   would have been silently suppressed inside quiet hours again - exactly the
   A2 defect. `notifyPerson` now carries both their `deduplicate` option and
   the bypass, and `reminder-dispatch.server.js` passes it.
3. **46 dictionary keys lived as `Object.assign(words.en, {...})` calls inside
   `language.jsx`.** They overwrote the locale JSON at import time and were
   invisible to the parity test, so the test was passing while reporting on a
   dictionary the app did not actually use. Folded into the JSON files; the
   `Object.assign` blocks are gone. A new test now asserts every literal
   `t("...")` key exists in `en.json`, so this cannot recur quietly.

### Where origin/main won, and why

- `reminder-dispatch.server.js` over the inline loop in `dispatch.js`: a
  per-occurrence claim token, real pagination, recorded delivery outcomes. Its
  `reminderDue()` keeps every rule A1-A5 established and calls `occursOn`, so
  A13's `end_date` ceiling reaches dispatch at no cost. Its catch-up window is
  15 minutes against this branch's 120 - theirs assumes a tighter scheduler.
- `companion-facts.server.js` over the raw Memory query. B1 now holds in two
  places: `getCompanion` excludes caregiver-only records for the patient only
  (a caregiver may legitimately see their own notes), and the retrieval engine
  excludes them for everyone, which is the path answers are spoken from.
- `isAllowedPushEndpoint` over an inline `https://` test, and a 409 with a
  user-scoped filter over this branch's 403 scan.
- A sanitised job error over this branch's `Gateway failure: ...` prefix. A
  provider message does not belong in a stored record.

### Still true after the merge

The two entity schema changes remain unpushed, and remain non-load-bearing:
`end_date` is only sent when a caregiver sets a last day, and the "abandoned"
write is inside a `.catch`. The Hindi and Marathi strings - 92 of them now -
are machine translations that no speaker has reviewed.

## Session 5 - what live testing found that the tests could not

The merged work was deployed. Verified against the running app, signed in with
the owner account:

- **S1 fixed.** `/patient/today?access_token=S1_PROBE_SHOULD_BE_IGNORED` left
  the stored token untouched and stripped the parameter. Before the deploy the
  same URL overwrote both session keys, so the vulnerability was live right up
  to it.
- **Sign-in works.** Email and password still authenticate, which S1's change
  to `getAppParams` could have broken for everyone.
- **The greeting renders Marathi**, from a key the server returns.

### The schema that was never a schema

`end_date` did not persist. The field was in the repo, in git, in the sandbox,
in the deployed server source and in the dialog on screen - and the entity
dropped it on every write.

`base44 deploy` from the builder deploys the site. Applying
`base44/entities/*.jsonc` to the data layer is a separate step, and it could
not run from this checkout at all: no `.app.jsonc`, so `base44 entities push`
answered "App not configured". With one added the push reported Reminder and
AgentSession among 36 entities updated - the first time A13's `end_date` and
B22's `abandoned` status existed as far as the database was concerned.

**A schema file is not a schema.** Nothing in the file, the commit, the sandbox
or the builder tells you otherwise. Any future entity change needs
`npx base44 entities push` and a redeploy, in that order.

Still unconfirmed at the end of this session: whether `end_date` round-trips.
After the entity push a save still did not come back on the record, which
points at the running worker holding the schema it started with. A redeploy
should settle it, and the check is one save and one reopen of the dialog.

### Two mistakes worth recording

- **A save landed on the wrong reminder.** Hand-rolled DOM traversal to find a
  row matched the wrong card, and "Take the bins out" was saved with an end
  date in 2020. Repaired and verified: 7:30 am, Every Monday, no end date, note
  intact. Playwright's own element refs are reliable and were available; the
  traversal was not.
- **A session token was saved to `window`** before a probe that triggers a
  document load, which destroyed it and signed the account out. `localStorage`
  survives that, and did on the second attempt.

Both were avoidable, and both happened against a live app holding one family's
real records.

### The accident found a real bug

`rejectIfPast` began `if (!data.active) return;`. A paused reminder skipped
every date check, so an impossible date saved quietly and the reminder looked
ordinary to whoever switched it back on. Fixed, with a test asserting the
short-circuit cannot return.

## Session 6 - the backlog closed

**99 tests pass, lint 0 errors, build clean.** 11 tests at the start of this
work, 99 now.

- [x] **Error states on every screen that loads data.** 25 queries had no error
      branch, so an unreachable server looked exactly like an empty care space:
      "Nothing here yet" when the truth was "we could not reach the server".
      On a dementia companion that is worse than an error - it tells someone
      their memories are gone. The audit had counted eleven of these and named
      ten, which is why C11 sat open as an arithmetic problem; detecting them
      instead of counting them found the real set. Three of them had
      `if (!data?.x) return null` ahead of the new guard, which made the card
      vanish silently on failure - the same disappearing act as A7 - so the
      ordering is asserted by test now.
- [x] **The caregiver screens are in the dictionary.** 539 strings across 90
      files. Hindi and Marathi deliberately left at 282 of 728 keys, because
      `translate()` falls back per key and a mistranslated medicine or date
      instruction is the failure that matters here. The parity test now asserts
      the direction that is actually an error - no key in hi/mr without an
      English counterpart - and reports coverage as a number. Patient-screen
      coverage stays absolutely asserted.
- [x] **The AI features work in Hindi and Marathi, in and out.** Only two of
      eight surfaces carried a language. Voice input was pinned to `en-IN`
      everywhere, so a Marathi speaker dictated into an English recogniser and
      got nonsense with no way to see why. `src/lib/languages.js` holds the
      codes, names, speech tags and prompt lines; `answerInLanguage()` carries
      the safety-critical half, that names, addresses, phone numbers, medicine
      names and times must survive untranslated in their original script.
- [x] **`docs/SYSTEM-DESIGN-REVIEW.md`** and `tests/tenant-guard.test.js`.
- [ ] **The `end_date` round trip.** Still unverified. Needs a redeploy after
      the entity push, then one save and one reopen of the dialog.

### Three mistakes in this session, all mine

1. The hook was inserted into a destructured parameter list, because the
   pattern for a component declaration matched a line ending in `({`. It has
   to end in `) {`. **`npm run lint` passed on the syntactically invalid
   file**; only `vite build` caught it. Lint is not a syntax gate here.
2. A prune of unused dictionary keys deleted 30 live ones. Keys reached through
   a ternary or a label table - `t(shared ? "savedFamily" : "savedPrivate")`,
   `t(labels[item.label])` - are invisible to a scan for `t("literal")`.
   Restored from the previous commit; the scan now reads every string literal
   inside any `t(...)` call.
3. Earlier in the day, a save landed on the wrong reminder because of
   hand-rolled DOM traversal, and a session token was lost to `window` across a
   document load. Both already recorded in session 5.

The pattern across all three: a sweep that is nearly right is more dangerous
than no sweep, because it reports success. Each is now covered by a test that
would fail rather than a habit that might hold.

