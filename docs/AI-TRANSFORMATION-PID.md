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
