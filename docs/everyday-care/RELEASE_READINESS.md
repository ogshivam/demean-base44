# Release readiness — 2026-12-27

## Decision

**Not ready for a family pilot.** Ready for deployment to the test workspace and a signed-in retest.

## Why

1. No reminder notification has ever been observed arriving on a device. This is the product's main promise.
2. Every fix in this branch is verified by tests and a build only, not on a signed-in screen.
3. Data export has not been downloaded and opened.
4. The round-2 S1 and S2 findings are fixed in code but not confirmed closed.

## Evidence held

- `npm run lint`: 0 errors.
- `npm test`: 409 passed, 0 failed. 16 of them are new regressions for QA2-01, 02, 03, 04, 05 and the follow-up rule.
- `npm run build`: exit 0.

## To reach "ready"

| Gate | Who |
|---|---|
| Deploy and publish in Base44 | Owner |
| Confirm the three scheduled workflows are enabled and have run | Owner, in the builder |
| Push received on one Android and one iPhone (installed to Home Screen) | Owner, with real devices |
| Signed-in retest of the tracker rows and export | QA agent or owner |
| Native read of Hindi and Marathi | Native speakers |
| Review PR #1 | Engineering |

## Unresolved risks

- The follow-up notice shares the "When someone asks for help" preference; a caregiver who switched that off gets neither.
- A 45-minute early acknowledgement is a behaviour change to a rule that had a test pinning the old behaviour.
- Keeping loaded data after a failed refresh relies on one notice to say it is stale; screens do not show a per-screen "last updated".
- Other `{ limit: 1 }` reads may share the paged-result bug found in observations.
