# Adaptive experience — release readiness

Branch `release/adaptive-experience`. Date: 2026-12-24.

**Verdict: ready to merge to `main`, not ready to be called verified.** Every layout change
is implemented and the whole public surface is clean under emulation. Four fifths of the
app has never been looked at on any screen, because that needs a sign-in nobody performed.

## Gates

| Gate | State | Evidence |
| --- | --- | --- |
| `npm run lint` | Pass | 0 errors |
| `node --test tests/*.test.js` | Pass | 313/313 |
| `npm run build` | Pass | clean |
| Locale parity, no duplicate keys | Pass | `tests/locale-parity.test.js`, `tests/locale-coverage.test.js` strict; 1325 keys in each of en/hi/mr |
| No hydration error on any public route | Pass | 12 routes × 12 viewports, zero |
| No horizontal overflow, 320–2560 | Pass (public only) | same run |
| Touch targets ≥44px at 390px | Pass (public only) | two inline-in-sentence links exempt |
| Signed-in routes verified | **Not done** | 49 of 61 routes, zero viewports |
| Physical device | **Not done** | emulation only |
| Screen reader, contrast, keyboard | **Not done** | — |
| Hindi/Marathi read by a native speaker | **Not done** | — |

## What is implemented

- `src/lib/useViewport.js` — one breakpoint source: 320 / 375 / 600 / 840 / 1200 / 1600,
  SSR renders at `mobile`.
- `DialogContent` — bottom sheet below `sm`, scrollable, safe-area padded; centred card
  from `sm`. Every dialog in the app inherits this.
- Safe-area and dynamic-viewport utilities in `src/index.css`; `overflow-x: clip` on
  `html, body`.
- Patient: bottom nav two rows of three below 600px, Home Display split layout from 768px,
  moments and memories grids re-flowed.
- Caregiver: nav grouped with headings, priority board usable on a phone, space switcher
  kept in the rail.
- Public and admin: five marketing pages, auth pages and admin record tables re-flowed;
  `RecordTable` was already fluid — the reported fixed-width-grid defect did not exist
  (0px overflow measured in permissions, invitations, activity, archived, engagement).
- Four bugs found and fixed outside the responsive brief: PriorityCard "Move to" rendered
  blank, `t(k) || "…"` printed raw keys, the phone priority list dropped `onMove`, the
  caregiver rail dropped `SpaceSwitcher`.
- One privacy defect found during integration: the contributor story draft was stored
  under `demean-story-draft-<id>`, which `clearOfflineCopies()` does not sweep, so a draft
  survived sign-out on a shared device. Key is now `demean:story-draft:<id>`.

## What blocks "verified"

**One sign-in.** A human signs in once in a browser window; the viewport matrix then runs
patient, caregiver, contributor and admin routes in that session. Without it every
authenticated route ships on the strength of a passing build, which is not evidence.

Attempted on 2026-12-24 against the local dev server and blocked: the login screen
answered **"Invalid app ID"**. `src/lib/app-params.js:37` reads
`import.meta.env.VITE_BASE44_APP_ID`, and nothing sets it locally, so the dev server
cannot authenticate against Base44 at all. A local `.env.local` carrying
`VITE_BASE44_APP_ID=6b104c8e416feec32be711f7` (the id already committed in `.app.jsonc`,
not a secret) and `VITE_BASE44_APP_BASE_URL` unblocks it. Until then, authenticated
verification has to happen against the deployed app, after publishing from the builder.

Everything else on the not-done list (physical device, screen reader, contrast, native
speaker) is work that cannot be done from this machine at all.

## Recommendation

Merge to `main`. Do not publish from the Base44 builder on the claim that the adaptive
work is verified — publish it as "implemented, public surface verified under emulation,
authenticated surface unverified", and close the sign-in gate before telling anyone the
app is good on a phone.

Related: [responsive-design-system.md](responsive-design-system.md) ·
[device-testing-matrix.md](device-testing-matrix.md) ·
[adaptive-experience-inventory.md](adaptive-experience-inventory.md) ·
[responsive-regression-report.md](responsive-regression-report.md) ·
[accessibility-review.md](accessibility-review.md)
