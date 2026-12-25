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
| `node matrix.js --anon --area=public --full` | every public route x 15 viewports |
| `node matrix.js --role=caregiver --area=caregiver` | caregiver routes at 390 / 768 / 1440 |
| `node matrix.js --role=patient --area=patient --lang=hi` | patient routes in Hindi |
| `node matrix.js --role=owner --routes=/data,/onboarding` | named routes |
| `node keyboard.js --anon --routes=/,/login` | Tab through: focus visible, on screen, not covered |
| `node literals.js` | English written into JSX instead of `t()` |
| `node inventory.js` | rebuild `docs/adaptive-experience-inventory.md` from evidence |

`matrix.js` writes `qa/evidence/<run>/matrix.json` (machine-readable), `summary.md` and
screenshots. Flags: `--full`, `--lang=hi|mr`, `--reduced-motion`, `--contrast=more|forced`,
`--shots=all|core|none`, `--run=<name>`.

## What a row means

| Status | Meaning |
| --- | --- |
| PASS | stayed on the route, rendered its content, probe found nothing |
| DEFECT | rendered, and the probe found something; the reason says what |
| FAIL | redirected to login, an error screen, or an almost empty page |
| REDIRECT | landed somewhere else; correct only if that is the expected permission outcome |
| BLOCKED | a dynamic route with no record to open |

The probe measures overflow **with the app's global `overflow-x: clip` lifted**, so the clip
cannot hide a defect. It also checks clipped text, targets under 44px on a phone and 24px
elsewhere, controls with no accessible name, content under a fixed bar, raw translation
keys, heading order, images without `alt`, broken images and text contrast.

It does not replace looking. Open the screenshots: the English left on the Hindi landing
page was found by reading one, not by a measurement.
