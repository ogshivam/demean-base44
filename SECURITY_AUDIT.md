# Security, privacy, and reliability audit

Date: 2026-12-05

## Scope and method

This review inspected the TanStack Start server functions, the reminder dispatch
route, server access helpers, entity schemas, AI entry points, and private-media
and export flows. It used source inspection and local build checks only; no
production data, credentials, scheduler, or real patient information was used.

## Remediated findings

| Severity | Finding | Evidence and remediation |
| --- | --- | --- |
| High | Companion answers could be presented as grounded solely because the model returned `grounded: true`, even when it named no valid memory source. This could present an unsupported answer as personal history. | `askCompanion` now returns a grounded answer only when at least one cited title resolves to a memory in the active care space. Otherwise it returns the established unknown-answer response and no sources. The model response is still an aid, not an authority. |
| Medium | A signed-in member could invoke Companion repeatedly without a Companion-specific usage limit or an AI-job audit record, allowing unbounded credit consumption. | `askCompanion` now records a minimally descriptive `AIJob` before model invocation and rejects additional requests after 12 attempts by the same member in the same care space in a rolling hour. It stores no question text in the job log. |
| Medium | Stored memory text was inserted into the Companion prompt without record delimiters or an explicit instruction-data boundary. | Each memory is now delimited as untrusted data and the model is told to ignore instructions found in it. Care-space scoping remains server-side. |

## Verified controls

- Authenticated server functions use `requireUser`; the request middleware alone
  is correctly documented as forwarding a token rather than authorizing a user.
- Privileged entity reads are generally preceded by `requireActiveMember`,
  `requireMember`, `requireOwner`, or `requireAdmin`; record IDs are compared to
  the resolved active care-space ID before mutation or disclosure.
- Care-space selection is resolved from active memberships, not from a caller
  supplied care-space ID. `switchCareSpace` verifies active membership before it
  writes the selected care space.
- Export downloads require the export permission, the active care space, the
  requesting user, and a ready private archive before minting a five-minute
  signed URL.
- Private media URL minting filters `MemoryAsset` records by active care-space
  ID. Invitation tokens are stored as hashes, are email-bound, expire after
  seven days, and are marked accepted or revoked server-side.
- `/api/reminders/dispatch` requires a server-side dispatch secret, uses a
  constant-time digest comparison, refuses missing secrets, and records the
  local delivery day to reduce duplicate delivery across repeated scheduler
  runs.

## Findings routed to feature completion

`Memory.created_by_id` is used by patient-owned transcription authorization but
is neither declared in `base44/entities/Memory.jsonc` nor written by
`createMemory`. This prevents the intended patient-owned-recording path from
being reliably determined. It is a functional authorization defect rather than
a cross-care-space disclosure; the feature workstream owns the schema and
creation correction. Security integration must review that change to ensure the
server, not the browser, sets it from `context.user.id`.

## Remaining limitations and recommendations

- The Companion limit is deliberately not described as a distributed atomic rate
  limit. Cloudflare workers can process concurrent requests and the entity API
  offers no compare-and-swap reservation in this application, so a short burst
  can pass the count before each attempt is recorded. The record is auditable
  and bounds ordinary repeated use; use platform edge rate limiting or an atomic
  counter if strict abuse resistance is required.
- Other credit-spending AI endpoints (memory drafting, suggestions, and natural
  language reminder parsing) have input bounds and permission checks but should
  be brought under a shared, server-enforced quota before broad release.
- Client-uploaded `file_uri` values are persisted after permission checks, but
  the current Base44 application has no ownership/provenance record tying a
  private upload to a care space. Do not claim complete protection against a
  caller who already knows another private file URI until uploads are issued or
  attested server-side.
- Invitation acceptance uses application-level read/update checks. The entity
  model has no uniqueness or conditional-update primitive visible in this
  repository, so a strict simultaneous-acceptance guarantee needs platform
  support or a transactional server primitive.
- Reminder dispatch is not an end-to-end delivery verification. Scheduler
  activation, dispatch-secret configuration, VAPID configuration, and a real
  device are still required to verify delivery and duplicate prevention.
- No regulatory-compliance assertion is made by this audit.

## Verification performed

| Check | Result |
| --- | --- |
| `npm run build` | Passed locally. The build emitted expected warnings that `VITE_BASE44_APP_ID` and `VITE_BASE44_APP_BASE_URL` are unset, so a locally built app cannot call the Base44 API. |
| `npm run lint` | Blocked by a pre-existing configuration error: `src/components/patient/PatientVoiceRecorder.jsx:128` references missing rule `jsx-a11y/media-has-caption`. The Companion changes introduced no lint error after correction. |
| Browser/integration/security regression tests | Not run: no test harness or authenticated Base44 environment was available. |
| Dependency audit | `npm ci` reported 12 dependency advisories (2 low, 9 high, 1 critical). No automated dependency upgrade was applied because the sprint prohibits broad upgrades; triage is required separately. |
