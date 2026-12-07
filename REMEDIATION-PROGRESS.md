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
- [ ] A13  no end_date field anywhere - every repeat is perpetual. SCHEMA CHANGE,
           needs Reminder.jsonc + recurrence.js + ReminderDialog. Not started.
- [x] A16  deterministic pickRoutineLog + self-heal; write is still not atomic (no platform primitive)
- Note: A7-A20 were HIGH/MEDIUM findings that appeared in no Codex batch.

## Batch 4

- [x] D8.1  9f2bc07  add caregiver personal language preference
- [x] D8.2  0c86622  add language to patient display settings
- [x] D8.3  48fc377  remove shell selectors and sidebar styling
- [-] D8.4 partial — personal settings sit outside the owner-only branch; non-owner browser verification requires a separate caregiver account
- [x] D8.5  853d28b  split locale dictionaries and interpolate parameters
- [x] D8.6  PatientDisplaySettings + VoiceCheckInFlow translated
- [ ] D8.7  not started
- [ ] D8.8  not started
- [ ] D8.9  not started
- [ ] D8.10  not started
- [ ] D8.11  not started
- [ ] D8.12  not started
- [ ] D8.13  not started
- [ ] D8.14  not started
- [ ] D8.15  not started
- [ ] D8.16  not started
- [ ] N1  not started

