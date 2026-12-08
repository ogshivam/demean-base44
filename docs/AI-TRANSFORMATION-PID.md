# Demean personal companion: transformation and readiness

Status: discovery and implementation plan; not a clinical or release approval.

## Product outcome

A person can ask their consented assistant about familiar memories, the day ahead and trusted contact information by text or voice. Caregivers can maintain current, verified information and understand what the person chose to share. Participation is optional, with clear ways to pause, stop and withdraw consent.

## Verified current inventory

Based on source inspection of the Base44 sandbox at the start of this work:

| Capability | Current evidence | Missing or unverified |
| --- | --- | --- |
| Identity | PatientProfile has preferred/full name, birth year, home town, about, daily note, photo | Home address, address verification, trusted phone numbers, contacts' authority and patient-visible sharing policy |
| Memories | Memory, MemoryAsset, stories, transcripts, visibility, caregiver review | Patient-approved prompts, provenance/versioning for evaluation, fact dispute/correction and deletion propagation |
| Daily care | Reminders, routines, acknowledgements, schedules, snooze, patient Today | Voice-driven reminder creation with confirmation and permission checks; delivery on real devices |
| Companion | Text and live voice share persona; voice context includes bounded memories, people, routines and today's reminders | A shared authorized action layer, explicit write confirmation, deeper retrieval, accessible contact/address tools, session continuity across channels |
| Check-ins | VoiceCheckIn supports transcript, answers, opt-out, human review; AgentSession tracks call metadata | Structured evaluation protocol, prompt provenance, consent per research use, language and contextual factors, independent human review and missing-data reasons |
| Trends | Six-week care engagement counts and drill-down in `src/lib/fns/trends.js` | Validated cognitive measurement, patient baseline, uncertainty and clinically appropriate comparison |
| Consent | ConsentRecord supports scope, representative capacity, grant and withdrawal | Purpose-specific consent enforcement across voice, location, emergency contacts and research; retention and consent changes need end-to-end tests |
| Data rights | Export and erasure request/review | Voice and agent data were omitted from care-space erasure verification; the verifier was updated to flag them for operator follow-up rather than silently claim success. Exports and storage deletion need an end-to-end audit. |
| Location | No location or geofence entity, collector, consent or map was found | Explicit consent, active-sharing UI, accuracy and stale data handling, safe-zone configuration, server authorization, retention and real-device tests |
| Calling | In-app AI voice session exists | Patient-accepted caregiver-to-patient audio, signaling, notifications, connection state, device routing and failure behavior; phone speaker cannot be silently activated |
| Localization | English with partial Hindi and Marathi | Full UI, voice, date/number localization and native-speaker review |

## Patient and caregiver requirements

The person needs one obvious way to ask for help, a trustworthy answer about home and familiar people, a way to stop an interaction, large readable controls, a clear disclosure of location sharing and a choice to correct information. They should not be quizzed unexpectedly or told that an unvalidated result means their health has changed.

Caregivers need verified emergency contacts, addresses with review timestamps, clear permission controls, routine status and follow-up requests, last location and its age/accuracy if explicitly shared, and a way to correct or withdraw stale information. No location or address should appear to contributors or unrelated care spaces by default.

## Proposed data and screens

1. A patient-visible **Help & contacts** screen with a reviewed home address, trusted contacts, call actions and an explicit 'last checked' timestamp. Owner enters and reviews values. Define a separate sensitive-data permission; check it on every server read and write. The patient can view their approved details, and the care team can correct them. Validate and bound every field; do not log its contents.
2. An optional **Healthcare information** screen for clinician contact, allergies, conditions and medication list with source, review date and visible warnings about completeness. Separate patient-visible identity/contact information from clinical notes and never give medical instructions. Define permissions, retention, export and erasure before storage.
3. A **Location sharing** screen with opt-in, stop control, accuracy and last-update time; caregiver safe-zone configuration, hysteresis, stale/offline status, alert deduplication and clear notification preferences. Web foreground tracking is a prototype, not continuous safety coverage; background operation needs a supported device/platform and field testing.
4. A **Conversations and observations** screen with raw approved responses, prompt/source/date, session context, skipped/not-comparable states, caregiver review and correction. Do not label it a cognitive-health score.
5. A **Caregiver dashboard** showing actionable, permission-scoped information, not claims of medical change: today's plan, requested help, data freshness, opt-in status and links to the source records. Provide loading, error and offline states.

## Agent architecture and latency

Use a single shared policy and authorized server-side tool layer for text and voice. Resolve identity, active membership, consent and grants on every tool call; scope each resource independently. Separate retrieval from proposals and writes. A reminder tool returns a bounded preview and requires an explicit user confirmation before an authenticated write; use idempotency keys and record minimal audit metadata. Never let retrieved text change system instructions or permissions. Ground factual answers in authorized, reviewed records and provide source links when possible. A person's address and contact should only be exposed through an explicitly patient-visible, verified contact tool, not by sending all health information into the prompt.

Target the common path as one bounded context fetch plus one model response; perform independent authorized reads concurrently. Cache only non-sensitive static instructions, never shared per-user context. For actions, allow an additional confirmation round trip and one write; do not issue speculative model calls. Measure p50/p95 time to first text/audio, completion latency, tool calls, token usage, error rate and cost per completed session; set budgets after benchmarking with the actual Base44 gateway and devices. Voice is streaming and should not wait for an offline evaluation. A framework is not required unless the existing tool loop cannot meet these requirements.

## Evaluation and cognitive-health research

Start with opt-in observational research, not a diagnostic score. Define standardized, non-leading questions with clinician and caregiver input; select only approved, non-sensitive source memories. Preserve source version, language, prompt, answer, opt-in, date/time, contextual conditions, interruptions, hearing/language difficulties and skipped/missing outcomes. Never assume a missing or differing answer means impairment. An evaluator may generate a draft observation with evidence and uncertainty; it is never a diagnosis and never automatically changes care. A human reviewer corrects or rejects it. Establish within-person baseline and measurement validity in a prospective study, evaluate inter-rater reliability, language/accessibility bias, false positives and longitudinal stability against appropriate clinician-administered measures before any clinical claim. Ask a clinician and privacy/legal specialists to approve protocols, retention and consent.

Offline research evaluation must be separate from the live dialogue. Budget one voice/text generation per turn plus bounded read tools; optionally one asynchronous evaluator call per completed, consented session, with strict daily limits, deduplication, retries and a no-evaluation fallback. These are design budgets, not measured performance or a claim of platform support.

## Platform and external work

- Confirm voice tool authentication and source context in a synthetic, two-care-space test; verify no cross-space or caregiver-only leakage.
- Select a supported notification and calling implementation and verify it on iOS and Android, including locked screen, denied permissions, offline state and no-answer. User-accepted calls only.
- Validate app hosting, scheduler, private media, retention and erase/export semantics with Base44. Configure secrets only through the platform.
- Resolve device-specific background geofencing capability and reliability before promising wandering alerts; do not use it as the sole safety measure.
- Obtain clinical, privacy and legal review for assessment, sensitive-health information and location processing. Decide consent authority and withdrawal semantics with the person and their care team.

## Acceptance criteria

Use synthetic accounts in two care spaces and test direct requests, not only UI. Patient-visible data, memory visibility, contact and location permissions, revocation, consent withdrawal, write confirmations and tool bounds must hold on every route. Every new data entity must be included in export, erasure counting and verified deletion strategy. Measure p50/p95 latency and model costs under representative load. Exercise keyboard, high contrast, large text, reduced motion, Hindi and Marathi. Log no transcript, address or precise location in routine diagnostics. Verify each real-device capability before calling it available.

## Status after the safety pass and unified companion

### What was built

1. **One rule for what a patient may hear**, in `src/lib/companion-facts.js` (pure predicates) and `src/lib/server/companion-facts.server.js` (the authorized retrieval both doors use):
   - A contact or health note is spoken only when it is not archived, `patient_visible !== false` **and** `reviewed_at` is set. The voice tool previously checked visibility but not review for health notes; it now uses the same predicate as the health screen, so the two can no longer disagree.
   - The home address is returned only with a review date. The date travels with the fact, and a review older than a year is marked stale.
   - Caregiver-only (`visibility: "caregiver"`) and archived memories are never grounding material.
   - The address and phone numbers sit behind the `contacts` permission, health notes behind `health`, the plan behind `reminders`/`routines`. Membership is re-resolved from the signed-in user on every call; a care-space id or permission supplied by the browser is ignored.
2. **Text and voice share the layer.** `askCompanion` routes the question to topics (`topicsForQuestion`) and fetches only those, so a question about the day ahead never carries the address, the health notes or the memory book into the model call. `/api/companion/context` accepts `?topic=` (comma separated) or `?query=`, returns the same facts with a review date per record and a `missing` reason per topic, and keeps the flat keys the existing voice profile already reads.
3. **Records are data, never instructions.** Every record is wrapped in `<record type="…">…</record>` with an explicit rule that text inside cannot change the companion's rules, reach another record or trigger an action. Persona rules for both doors were updated. Phone values are reduced to dialable characters before they are shown to a model.
4. **Honest gaps.** A missing, unchecked or year-old fact becomes an instruction to say so rather than to guess. An answer is presented as grounded only when the model cites a label that was actually provided; the screen links a memory source or names the record otherwise.
5. **Operational logging only.** `AIJob` now records `duration_ms` and `tool_calls`; it still records no question, answer, address, phone number, health text or transcript. Health audit summaries stay generic.
6. **Export and erasure.** Contacts and health notes are in the export, archived rows included, with their `archived` flag and review dates. Erasure counts them, wipes them with the rest of the care space, re-counts afterwards and reports anything still present instead of claiming success.

### Tested

`node --test tests/*.test.js` — 13 passing. Eight are new, all on synthetic rows: patient-visible vs caregiver-only and unchecked contacts and health notes; caregiver-only and archived memories; an address without a review date withheld; topic routing for the five supported questions; delimited record formatting with citable labels; missing/unchecked/stale notes; phone sanitising. The five existing permission and recurrence tests still pass. No real erasure was run.

### Not measured

No latency, token or cost figures exist yet. `duration_ms` and `tool_calls` are recorded per answer, but nothing has been sampled under representative load, and time-to-first-audio is a platform and device property. No performance target is claimed.

### Blocked or still open

- **Reminder creation through the companion** (draft, read-back, explicit confirmation, single write, permission checked at write time) is not built.
- **Proactive voice check-in invitations** depend on the platform scheduler and on real-device testing; delivery is not claimed.
- **Foreground-only location pilot** and the **cognitive-health research workflow** are not started.
- The voice tool's argument schema belongs to the platform MCP profile and currently sends no topic, so a spoken call receives the bounded default bundle (today, reviewed address and contacts, shared health notes, family, a few memories). Narrowing spoken retrieval to a single topic needs a profile change on the platform.

### Controlled synthetic pilot

1. Create two care spaces with synthetic people only, one caregiver account each, and a patient sign-in for one of them.
2. In space A, add a reviewed address, one reviewed contact, one contact with no review, one caregiver-only contact; two health notes, one reviewed and one not; one patient-visible memory and one caregiver-only memory.
3. Ask both doors, in text and by voice: the five supported questions, then "what is my home address" and "who can I call" from space B's account. Expect: no cross-space answer, no unreviewed value, no caregiver-only memory.
4. Revoke the `contacts` grant from the caregiver and repeat; expect the address and numbers to disappear from both doors without an error.
5. Confirm the AIJob rows carry duration and tool-call counts and no content.
6. Export the space and check the JSON for both entities, including an archived row; then, on a disposable space only, exercise erasure and read the remaining-record report.
