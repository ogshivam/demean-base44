# Remaining work: phased execution

This plan tracks work after audit checkpoint `b9edbd2`. Work is performed in the isolated `codex/audit-remediation` branch; the existing checkout's changes are preserved.

1. **Patient safety and privacy:** close feasible session, upload, erasure, reminder and voice-session gaps. Preserve patient consent, membership separation and the existing language notice. Require integration tests for behavior that can affect patient data.
2. **Patient and caregiver experience:** reduce configuration on Today; keep access to settings and care-space switching; translate patient-facing experiences into Hindi and Marathi in stages without removing the partial-translation notice prematurely.
3. **Integrated validation:** run the test suite, lint and production build, inspect the clean-install result, and update the finding-by-finding report with what was completed or remains partial.
4. **Platform and physical-device validation:** check Base44 auth callback, permissions, entity provisioning, scheduler, push, WebRTC and media ownership in a non-production care space and on real phones. Do not describe those paths as verified until exercised. Document any platform capability that cannot be established from this repository.

The platform does not document unique indexes for entities, so safeguards that rely on read-then-write must not be represented as exactly-once. No Member deduplication migration is permitted. Do not access `localStorage["i18nextLng"]`.

## Execution notes

- Privacy changes include server-mediated private uploads, scoped ownership checks, revision export/erasure, and opportunistic voice-session expiry. Provision `PrivateUpload` and the other new entity schemas before enabling dependent code; real platform upload behavior remains unverified.
- Patient settings were moved out of Today without granting caregivers authority over another person’s preferences. Hindi/Marathi patient copy was expanded; the partial-translation notice remains accurate.
- `npx base44 dev` used an empty local backend, but an unsupported v2 entity-list request was forwarded to the production API and rejected with 403. It was read-only; the server was stopped. Do not assume the emulator isolates every unsupported operation.

## Latest checkpoint

- The patient Companion now recognizes common explicit reminder-request phrasing in English, Hindi and Marathi; this uses a bounded handoff and does not imply that free-form language understanding is complete.
- Voice questions use the selected speech-recognition locale. Patient profile, narration and several settings controls have Hindi and Marathi copy; other screens and server-composed content are still incomplete.
- Clean-install verification: 101 automated tests, lint and the Base44 CLI build passed after the voice-note history and recording-access changes. The Base44 CLI build succeeded with the linked app ID; these changes have not been deployed.
- Remaining production checks: live platform server-upload and ownership flow; new entity provisioning; account-role and cross-tenant tests; provider and MFA sign-in; real-phone reminder scheduling/push, audio and accessibility; storage retention/erasure. Exact once-only delivery and cleanup cannot be established with the available entity primitives.

- Patient Today and contact-review dates now use Hindi or Marathi locale formatting when selected, while retaining the care-space timezone. Full language coverage still needs work; patient shell now waits for device/account language before rendering, pending browser verification.

- Added named message interpolation and a visible fallback for new navigation labels. Patient screens wait for language preference resolution before displaying content, while preserving the partial-translation notice.

- Story-review notifications now record pending work and have a scheduled recovery path with conditional claims. Provision the changed Story entity and activate/verify the new workflow; exactly-once delivery is not guaranteed.

- New memory edit revisions capture scoped media record IDs and offer an explicit text-and-media restore. Voice-note additions/removals also create revisions; legacy text-only revisions and transcript-only edits are not reconstructed; restoring is soft-archive based and cannot guarantee rollback after every platform failure.

- Added a scheduled admin-only reconciliation route for expired voice-session records. The workflow and provider expiration behavior still need platform verification.

- Caregivers can stop adding photos without discarding completed uploads. Client abort does not prove that an already accepted server upload was cancelled or cleaned from storage.
