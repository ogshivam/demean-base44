# Audit remediation status

Baseline: `a71581a` (the current remote main when this work began). The original checkout had uncommitted changes and was behind that baseline, so this work is in the separate `codex/audit-remediation` worktree. Status is for code in that branch, not a deployment. This document records the assessed findings; it does not assert that the app is production ready.

## Reminders and scheduling

| Finding | Status | Evidence or limitation |
| --- | --- | --- |
| A1 | Fixed | Only provider-accepted delivery sets `last_delivered_on`; failures retain retry eligibility and outcome. In-app records use an occurrence key to limit duplicate retries. |
| A2 | Fixed | Scheduled reminders bypass quiet hours but continue to respect explicit notification and category opt-outs. |
| A3 | Fixed | Snooze is independently due for up to two hours, including across midnight; integration coverage added after the fix. |
| A4 | Fixed | Server rejects future acknowledgement and the timeline hides its Done button. |
| A5 | Fixed | Catch-up is bounded to two hours; delivery tests cover delayed dispatch. |
| A6 | Fixed | Schedule changes reset delivery, acknowledgement, snooze, dismissal and claim state. |
| A7 | Fixed | Snoozed items show their return time and Today refreshes every 30 seconds while active. Background/device behavior remains unverified. |
| A8 | Fixed | Reminders, routines and patient voice check-in show retryable failures. |
| A9 | Fixed | Voice check-in failures show an alert and leave the answers available for retry while the page stays open. No durable draft is claimed. |
| A10 | Fixed | Typed responses are limited to 800 characters; overlong speech is retained for editing and cannot be submitted until shortened. |
| A11 | Fixed | Permission copy is used only for explicit 403; other failures offer retry. |
| A12 | Fixed | Failed check-in loads no longer appear empty. |
| A13 | Fixed | Recurring reminders support a validated inclusive end date in entity, server, dialog and recurrence calculation. |
| A14 | Fixed within bound | The two-hour catch-up covers a normal one-hour DST spring gap, not arbitrary outages or gaps longer than the window. |
| A15 | Fixed | Past or invalid dated AI proposals require clarification. |
| A16 | Partial | Duplicate routine logs are read in a deterministic order. The platform has no unique index, so concurrent writes can still create duplicate rows. |
| A17 | Fixed | Foreground nudge uses a ten-minute catch-up window and a per-occurrence in-memory guard. |
| A18 | Fixed | Acknowledged reminders are excluded from foreground nudges. |
| A19 | Fixed | Repeated same-day acknowledgement returns without repeating writes or notices. |
| A20 | Already fixed | Current English string already says “can see”. |

## Content and Companion

| Finding | Status | Evidence or limitation |
| --- | --- | --- |
| B1 | Already fixed | Current baseline filtered caregiver-only memories in prompts and grounding; an integration test covers both paths. |
| B2 | Fixed | Signed media IDs are batched in groups of 30. |
| B3 | Fixed | Same batched media hook covers detail pages. |
| B4 | Fixed | Successful photo uploads are retained when a later file fails. |
| B5 | Fixed | The file limit is enforced before uploading. |
| B6 | Fixed | Undecodable images are rejected with a message instead of storing an unviewable original. |
| B7 | Fixed | Supported photos are re-encoded; failure and GIF paths reject rather than retain original metadata. |
| B8 | Fixed in code | Export collections are paginated; live backend cursor behavior remains unverified. |
| B9 | Fixed | Archived assets are excluded from Moments and media signing checks the parent. |
| B10 | Fixed in code | Libraries and assets paginate with scoped counts; large-library performance remains unverified. |
| B11 | Fixed in code | Eligible records paginate and rotate across pinned, anniversary and other memories. |
| B12 | Fixed in code | Patient and caregiver daily selections cover all authorized records. |
| B13 | Fixed | Contributor load failures show retry. |
| B14 | Fixed | Caregiver library failures show retry. |
| B15 | Fixed | Returned stories can be edited and resubmitted; rejected stories remain closed. |
| B16 | Fixed in code with limit | Review notices have a conditional claim and scheduled recovery; explicit opt-outs stay suppressed. Concurrent provider delivery is not exactly-once, and workflow activation needs platform verification. |
| B17 | Fixed | Distinguishes 403 from other review errors. |
| B18 | Fixed | Memory detail has a retryable error state. |
| B19 | Fixed | Search failure is distinct from no results. |
| B20 | Fixed | Rate limits no longer produce the misleading missing-memory explanation. |
| B21 | Fixed with limit | Failed calls are excluded from the Companion limit; counting is not atomic under concurrency. |
| B22 | Partial | Session expiry is recorded; pagehide attempts cleanup and an admin-only scheduled workflow reconciles expired rows. Workflow activation, provider expiry and reliable unload delivery remain unverified. |
| B23 | Partial | Hourly reservation and active-session cap are best effort, not atomic. |
| B24 | Fixed | Suggestions do not apply to archived or patient-hidden memory records. |
| B25 | Fixed | Accepted tags update the tag index. |
| B26 | Fixed with limit | Media hook refreshes periodically; non-hook signed URL consumers remain. |
| B27 | Partial | A stop action aborts the client request and preserves completed photos. A server upload already accepted can still finish and leave unreferenced storage; platform cleanup remains unverified. |
| B28 | Fixed | Single-character searches are accepted. |
| B29 | Fixed in code | Each search group has independent cursor-based Show more; real backend cursor behavior remains unverified. |
| B30 | Fixed | Preview object URLs are revoked. |
| N1 | Already present | Archive UI existed in the current baseline; its icon now has an accessible name. |
| N2 | Partial | New edit revisions can explicitly restore text and media; legacy text-only revisions remain text-only. Revision records are exported and erased with the care space. Voice-note additions and removals also save a revision. Transcript-only edits and edits before deployment have no earlier snapshot; entity provisioning is required. |

## Security and session

| Finding | Status | Evidence or limitation |
| --- | --- | --- |
| S1 | Fixed in code; verification open | Per-tab, expiring, one-use nonce binds URL-token handoffs. Real provider, hosted login, MFA and popup callbacks must be checked. |
| S2 | Fixed | Invitations cannot delegate permissions the inviter lacks, including implicit contributor permissions. |
| S3 | Fixed | Signing requires memory-view permission and a visible, unarchived parent and asset. Bulk API omits forbidden IDs rather than returning 404. |
| S4 | Fixed in code | A server 401 clears cached identity and offline copies and returns to sign-in; browser session-expiry journey remains to be checked. |
| S5 | Fixed in code | Area-level beforeLoad role gates added; data operations still enforce server permissions. |
| S6 | Partial | No-referrer policy and a client-side idle timeout added; observed patient speech renews activity. CSP and platform-controlled token lifetime remain open; cross-tab and device testing remain necessary. |
| S7 | Fixed with limit | Reset token removed from address bar; referrer policy helps but the initial request occurs before client cleanup. |
| S8 | Partial | New signed URLs use five-minute validity and several consumers refresh; already issued or absolute URLs and other consumers remain. |
| S9 | Partial | Best-effort per-caller AI reservations and a voice-session cap added; counters are not atomic and schema deployment must precede use. |
| S10 | Partial | New uploads are mediated by an authenticated server operation and bound to the uploader, care space and purpose in a service-only registry. Entity provisioning and real Base44 upload verification are required; pre-existing storage objects remain a separate retention concern. |
| S11 | Fixed | Roster email visibility is permission-gated; current profile endpoints were already gated. |
| S12 | Already fixed with limit | Existing endpoint-owner check rejects another user's subscription; concurrent registration still lacks unique-index guarantees. |
| S13 | Partial | Sign-out attempts server disable, browser unsubscribe and worker unregister; timeout/offline failure and real-device behavior remain. |
| S14a | Fixed | Voice-to-memory conversion checks check-in permission. |
| S14b | Fixed | Throttle eviction no longer wipes all live counters. |
| S14c | Partial | Unknown-IP traffic does not block the scheduler, but lacks per-IP throttling. |
| S14d | Skipped | The relevant Base44-managed error-capture file must not be edited under the project instructions. |
| S14e | Already fixed | Current dispatcher paginates care spaces and reminders. |
| S14f | Fixed | Push target is constrained to same origin. |
| S14g | Fixed | Care-space erasure requests are restricted by role. |
| S14h | Fixed | Revoked-user sign-out clears offline copies. |
| S14i | Fixed with limit | Offline copies expire after 24 hours and are cleared on server 401; device behavior remains to be verified. |
| S14j | Fixed | Login responses use generic credential errors. |
| S14k | Fixed in code | Hosted return URL is absolute; platform-hosted callback behavior remains unverified. |

## UI and language scope

| Finding | Status | Evidence or limitation |
| --- | --- | --- |
| U1 | Fixed in code | Missing or unreviewed names no longer render “there”; the caregiver can see a review prompt when authorized. Original live cause remains unverified. |
| U2 | Partial | Patient check-in, memory creation, profile, Companion and voice controls have additional Hindi/Marathi copy. Today and contact-review dates follow the selected locale; other screens, server messages and formatting remain incomplete. |
| U3 | Fixed in code | Checkbox labels and targets enlarged; physical-device and screen-reader verification remains. |
| U4 | Fixed | New check-ins default to private; existing saved choices are preserved. |
| U5 | Partial | Notification preferences moved from Today to the patient settings dialog. Caregivers cannot edit another person’s notification preferences; device setup remains on Today. |
| U6 | Withdrawn / smaller issue fixed | No Member migration was run. Authorized circle viewers can distinguish identical names using email. |
| U7 | Fixed in code | Language, care-space switcher and data link moved into patient settings; text-size settings remain available in the header. |
| U8 | Open | Scheduler, secrets and real physical-device push delivery remain unverified. |
| D2 | Partial | Named interpolation and missing navigation-label fallback added. Patient shell waits for stored/account language before rendering; full translation and live hydration verification remain open. |
| D8 steps 1–4 | Fixed | Language selection moved to settings. |
| D8 steps 5–8 | Skipped | Remaining translation work is incomplete; the accurate partial-translation notice remains. |

Part C identified ten concrete route files despite saying eleven; all ten received error handling. No Member deduplication migration was run and no app code reads or writes `i18nextLng`.

The audit's proposed S3 return-404 behavior differs from the existing bulk API contract, which omits inaccessible IDs. The proposed B7 one-line change would have retained GIF or failed-decode originals; these paths now reject instead. Current source already had a Node test suite despite the audit's statement that no harness existed.
