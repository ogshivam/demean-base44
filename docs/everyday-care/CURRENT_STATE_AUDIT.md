# Current state audit — 2026-12-27

Read from the code on `main` at `c5f8f92`. Not a live test.

## Shape

- 72 route files: 13 public, 22 caregiver, 13 patient, 6 admin, 9 API, the rest auth and shared.
- 43 entities, 36 server-function modules, 3 scheduled workflows (deliver due reminders every 5 minutes, recover reminder notices, invite to talk).
- Three languages, about 1,800 keys each, with parity tests.

## Findings that drove this release

| Area | Actual behaviour found | Priority |
|---|---|---|
| Reminder acknowledgement | Done button gated on the exact due minute; Now bucket opens 45 minutes earlier. | P0, fixed |
| Observations | Every save created a row; form never reloaded; nav had no entry for the screen. | P0, fixed |
| Failed refetch | Any refetch error replaced loaded content on about 50 screens. | P0, fixed |
| Clock | Today and Home Display used the server's minute from load time. | P0, fixed |
| Caregiver push | The only place to subscribe a device was the patient's Today screen. Caregivers could not receive a push at all. | P1, fixed |
| Caregiver preview | A caregiver on the patient's Today could mark reminders done with one tap. | P1, fixed |
| Push delivery | The workspace has had zero push subscriptions. Delivery has never been observed on hardware. | P0, open |
| Scheduled workflows | Defined in the repo. Whether they run in production has not been evidenced. | P0, open |
| Notification failure reasons | `usePushNotifications.js` holds about ten English sentences shown to users. | P1, open |
| Paged filter misuse | `filter(query, options)` returns a page; `[0]` on it is always undefined. Fixed in observations. `access.js:981`, `insights.js:68`, `engagement.js:150/175`, `notifications.js:50` use `{ limit: 1 }` and were not each re-read. | P1, open |
| Server messages | `fail()` messages and notification titles are English and reach the screen through `error.message`. | P2, open |
| Export | Download and archive contents never verified. | P0, open |
| Session expiry | Only two forms keep a draft. | P1, open |

## Duplicated or overlapping screens

Check-ins, voice check-ins, engagement and trends all describe "how things have been" from the same check-in grant. They now sit together under Reports but are still four screens. Merging them is a design decision, not done here.

## Unreachable before this release

`/caregiver/care-observations` (no navigation entry). `/patient/companion` was reachable only from a tile on Today.
