# Browser QA harness

Isolated from the app: its own `package.json`, nothing here ships, and the app's
`package.json` does not depend on it. Everything a run produces goes to `qa/` at the repo
root, which is gitignored — profiles hold live sessions and screenshots can show care data.

## Set up once

```
cd tools/browser-qa && npm install        # Playwright; uses the Chrome already installed
```

Local sign-in needs a gitignored `.env.local` at the repo root:

```
VITE_BASE44_APP_ID=<the id in .app.jsonc>
VITE_BASE44_APP_BASE_URL=https://<your-app>.base44.app
```

Then `npm run dev` in the repo root.

## Signed-in sessions

The harness never types a password. Open one window per role and sign in yourself:

```
node session.js --role=caregiver     # also: owner patient restricted contributor admin multi fresh
```

Leave the window open. Every other script attaches to it over a local debugging port, so
one sign-in serves any number of runs. Use synthetic test accounts only.

## Scripts

| Script | What it does |
| --- | --- |
| `node matrix.js --anon --area=public --full --verify` | every public route x 15 viewports; exit 1 on any failed check |
| `node matrix.js --role=caregiver --area=caregiver` | caregiver routes at 390 / 768 / 1440 |
| `node matrix.js --role=patient --area=patient --text=xlarge` | patient routes at the app's largest text size |
| `node matrix.js --role=patient --area=patient --appearance=app-high` | the patient's own high-contrast theme |
| `node matrix.js --anon --area=public --appearance=system-more` | the system "increase contrast" preference |
| `node matrix.js --anon --area=public --appearance=forced` | forced colours |
| `node matrix.js --role=caregiver --area=caregiver --lang=hi --set-account-language` | Hindi, signed in (see Language) |
| `node matrix.js --anon --area=caregiver --verify` | negative test: every protected route must send a visitor to sign in |
| `node matrix.js --role=owner --routes=/data,/onboarding` | named routes |
| `node keyboard.js --anon --routes=/,/login` | Tab through: focus visible, on screen, not covered |
| `node literals.js` | English written into JSX instead of `t()` |
| `node inventory.js` | rebuild `docs/adaptive-experience-inventory.md` from evidence |

`matrix.js` writes `qa/evidence/<run>/matrix.json` (machine-readable), `summary.md` and
screenshots. Other flags: `--full`, `--reduced-motion`, `--dialogs` (open each dialog a page
offers and measure it), `--expect=allowed|denied|login|any`, `--settle=<ms>`,
`--shots=all|core|none`, `--run=<name>`.

`--verify` is verification mode: the process exits 1 if any row is FAIL, DEFECT, BLOCKED or
REDIRECT, or if nothing at all was verified. Without it a run always exits 0.

## What a row means

Each row carries five separate verdicts - `navigation`, `functional`, `network`, `layout`,
`accessibility` - the findings behind them, and one overall status:

| Status | Meaning |
| --- | --- |
| PASS | the right page, ready, in the requested language and display mode, nothing found |
| EXPECTED | a negative test that came out right: a refusal that should be a refusal |
| DEFECT | the right page, working, with a layout or accessibility finding |
| FAIL | not the page, or not working. The reason starts with a code (below) |
| BLOCKED | a precondition was missing: no window, not signed in, no record to open |
| SKIPPED | the requested mode does not apply here (a patient text size on a caregiver page) |
| REDIRECT | landed elsewhere on a route where nothing is asserted |

FAIL codes: `NAV_FAILURE`, `NAV_TIMEOUT`, `HTTP_ERROR`, `LOGIN_REDIRECT`, `PERMISSION_DENIED`,
`UNEXPECTED_REDIRECT`, `ACCESS_NOT_DENIED`, `INCORRECT_ROLE`, `PERSISTENT_LOADING`,
`MISSING_PAGE`, `ERROR_SCREEN`, `EMPTY_RESPONSE`, `MISSING_CONTENT`, `MISSING_PRIMARY_ACTION`,
`RUNTIME_EXCEPTION`, `HYDRATION_ERROR`, `INCORRECT_LANGUAGE`, `INCORRECT_DISPLAY_MODE`,
`CRITICAL_REQUEST_FAILED`, `DATA_LOAD_FAILED`, `PROBE_FAILED`.

A route's line in `summary.md` reads PARTIAL when its widths disagree.

What decides a result lives in `classify.js` and `prefs.js`, which have no browser in them and
are tested by `tests/qa-harness.test.js` in the app's own `npm test`.

### Page readiness

A 200 response and a screenful of text are not a page: the loading screen and the not-found
screen have both. `readiness.js` lists, per route, what must be visible and what the page's
primary action is, as selectors so one table serves every language. Entries marked
UNCONFIRMED in that file have not yet passed in a signed-in run.

### Requests

Every response of 400 or more and every failed request is classified by who served it and what
it was: the app's own document, script or stylesheet (`critical`), its own data call (`data`),
its own image or font (`asset`), somebody else's (`info`, recorded, never a failure), cancelled
by navigation (`aborted`), or a refusal that is the correct answer for the row (`expected`).
Nothing is ignored by provider name.

### Display modes

The patient's text size and contrast are stored under `demean:patient-display` as
`{ textSize: "standard" | "large" | "xlarge", contrast: boolean }`. The harness writes that
object, then checks on every row that `data-patient-text-size`, the computed root font size and
`data-patient-contrast` match. A request that is not on screen is `INCORRECT_DISPLAY_MODE`.
The four appearances are separate runs because they are separate things: `standard`,
`app-high` (the patient's own theme), `system-more` (`prefers-contrast: more`) and `forced`
(`forced-colors: active`).

Contrast is measured on the rendered colours, with ancestor opacity multiplied in, and each
finding is tagged `[button]`, `[error]`, `[badge]`, `[navigation]`, `[dialog]`, `[placeholder]`
or `[text]`. Disabled controls are measured and recorded but do not fail a row (WCAG 1.4.3
exempts them). `contrastCovered` in each row counts what was measured per kind, so a run that
met no dialog does not read as having covered dialogs.

### Language

A signed-in account's saved `preferred_language` overrides the device setting, so asking for
Hindi proves nothing. Each row records the requested language, the document's `lang`, the
share of visible letters that are Devanagari, sample labels, English strings on screen that
the language has its own words for, and raw keys. A page still in English is
`INCORRECT_LANGUAGE`. `--set-account-language` changes the account's language through the
app's own control, and puts it back when the run ends; the run records both and says so loudly
if the restore failed.

It does not replace looking. Open the screenshots: the English left on the Hindi landing
page was found by reading one, not by a measurement.
