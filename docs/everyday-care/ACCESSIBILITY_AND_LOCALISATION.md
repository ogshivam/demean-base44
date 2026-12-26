# Accessibility and localisation

## Localisation in this release

- 62 keys added per language; 35 hardcoded strings removed from signed-in screens.
- Role names and invitation statuses are translated through `src/lib/labels.js`.
- Parity, placeholder, duplicate and cross-language word tests pass.

Still English: failure reasons in `usePushNotifications.js`; server `fail()` messages and notification titles and bodies; page titles in the browser tab; the admin provisioning page.

**No native speaker has read the Hindi or Marathi.** Status: REQUIRES HUMAN OR CLINICAL REVIEW.

### Native-speaker checklist

For each language, on a phone: sign-in; Today with a due, a postponed and a later reminder; "Not today"; Ask for help; Talk to Ada; My people; the notification test and both answers; caregiver Today, a reminder form, observations, invitations with each status; every error panel (no connection, pause, not shared). Mark each string natural, stiff or wrong, and say what a family would actually say.

## Accessibility in this release

- New controls meet the 44 px minimum; patient controls are 52 px or more.
- The preview banner, offline notice and observation conflict use `role="status"` or `role="alert"`.
- The header Help button carries `aria-current` on its own page.

Not done: screen-reader pass, keyboard pass, contrast measurement and the 14-width visual check for the changed patient header and four-item bar.
