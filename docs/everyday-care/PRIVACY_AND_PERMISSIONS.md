# Privacy and permissions

## Changed in this release

- **Preview is read-only.** A caregiver on the patient's Today cannot mark anything until they choose to act on the person's behalf. What they then do is audited under their own account, as before.
- **Revoked access leaves the screen.** Loaded data is kept through an outage or a rate limit, but never through a 401, 403 or 404.
- **Observations stay private to their grant.** The new navigation entry is shown only with `observations.view` and never to the patient role; the server check is unchanged.
- **Follow-up notices are generic.** No reminder title, no name; a lock screen is not private.
- **No permission was loosened.** The one rule that widened is when a reminder may be marked done (45 minutes early), which is not an access rule.
- The last confirmed notification time is kept on the device only, outside account data.

## Unchanged and still open

- Patients cannot request a correction or hide an upsetting memory themselves.
- Shared-device identification and remote sign-out are not built.
- Erasure and export journeys are unverified end to end.
- PR #1 (patient safety and privacy audit findings) is still open and unreviewed.
- No claim is made about any AI provider's retention or training, or about regulatory status.
