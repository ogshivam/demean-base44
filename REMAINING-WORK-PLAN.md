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
