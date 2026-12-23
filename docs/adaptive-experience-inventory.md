# Adaptive experience — route inventory

Generated from `src/routes/**` on the branch `release/adaptive-experience`.
Every rendered page in the app, with the role that reaches it. `Verified`
stays `no` until a human has looked at that route's screenshots at the
viewports in `docs/device-testing-matrix.md` — a passing build is not
evidence of good responsive behaviour.

61 page routes. API routes under `src/routes/api/` are excluded: they render nothing.

| Route | Component | Role | Mobile | Tablet | Desktop | Verified |
| --- | --- | --- | --- | --- | --- | --- |
| `/accept-invitation` | `src/routes/_authed/accept-invitation.jsx` | any signed-in | pending | pending | pending | no |
| `/admin/activity` | `src/routes/_authed/admin/activity.jsx` | admin | pending | pending | pending | no |
| `/admin/erasure` | `src/routes/_authed/admin/erasure.jsx` | admin | pending | pending | pending | no |
| `/admin/platform` | `src/routes/_authed/admin/platform.jsx` | admin | pending | pending | pending | no |
| `/admin/provisioning` | `src/routes/_authed/admin/provisioning.jsx` | admin | pending | pending | pending | no |
| `/admin/users` | `src/routes/_authed/admin/users.jsx` | admin | pending | pending | pending | no |
| `/admin` | `src/routes/_authed/admin.jsx` | admin | pending | pending | pending | no |
| `/caregiver/activity` | `src/routes/_authed/caregiver/activity.jsx` | caregiver | pending | pending | pending | no |
| `/caregiver/archived` | `src/routes/_authed/caregiver/archived.jsx` | caregiver | pending | pending | pending | no |
| `/caregiver/care-observations` | `src/routes/_authed/caregiver/care-observations.jsx` | caregiver | pending | pending | pending | no |
| `/caregiver/checkins` | `src/routes/_authed/caregiver/checkins.jsx` | caregiver | pending | pending | pending | no |
| `/caregiver/contacts` | `src/routes/_authed/caregiver/contacts.jsx` | caregiver | pending | pending | pending | no |
| `/caregiver/dashboard` | `src/routes/_authed/caregiver/dashboard.jsx` | caregiver | pending | pending | pending | no |
| `/caregiver/engagement` | `src/routes/_authed/caregiver/engagement.jsx` | caregiver | pending | pending | pending | no |
| `/caregiver/health` | `src/routes/_authed/caregiver/health.jsx` | caregiver | pending | pending | pending | no |
| `/caregiver/invitations` | `src/routes/_authed/caregiver/invitations.jsx` | caregiver | pending | pending | pending | no |
| `/caregiver/memories/$memoryId` | `src/routes/_authed/caregiver/memories.$memoryId.jsx` | caregiver | pending | pending | pending | no |
| `/caregiver/memories/index` | `src/routes/_authed/caregiver/memories.index.jsx` | caregiver | pending | pending | pending | no |
| `/caregiver/permissions` | `src/routes/_authed/caregiver/permissions.jsx` | caregiver | pending | pending | pending | no |
| `/caregiver/priority` | `src/routes/_authed/caregiver/priority.jsx` | caregiver | pending | pending | pending | no |
| `/caregiver/profile` | `src/routes/_authed/caregiver/profile.jsx` | caregiver | pending | pending | pending | no |
| `/caregiver/reminders` | `src/routes/_authed/caregiver/reminders.jsx` | caregiver | pending | pending | pending | no |
| `/caregiver/responsibilities` | `src/routes/_authed/caregiver/responsibilities.jsx` | caregiver | pending | pending | pending | no |
| `/caregiver/review` | `src/routes/_authed/caregiver/review.jsx` | caregiver | pending | pending | pending | no |
| `/caregiver/routines` | `src/routes/_authed/caregiver/routines.jsx` | caregiver | pending | pending | pending | no |
| `/caregiver/search` | `src/routes/_authed/caregiver/search.jsx` | caregiver | pending | pending | pending | no |
| `/caregiver/settings` | `src/routes/_authed/caregiver/settings.jsx` | caregiver | pending | pending | pending | no |
| `/caregiver/trends` | `src/routes/_authed/caregiver/trends.jsx` | caregiver | pending | pending | pending | no |
| `/caregiver/voice-checkins` | `src/routes/_authed/caregiver/voice-checkins.jsx` | caregiver | pending | pending | pending | no |
| `/caregiver` | `src/routes/_authed/caregiver.jsx` | caregiver | pending | pending | pending | no |
| `/contribute/` | `src/routes/_authed/contribute/index.jsx` | contributor | pending | pending | pending | no |
| `/contribute` | `src/routes/_authed/contribute.jsx` | contributor | pending | pending | pending | no |
| `/data` | `src/routes/_authed/data.jsx` | any signed-in | pending | pending | pending | no |
| `/onboarding` | `src/routes/_authed/onboarding.jsx` | any signed-in | pending | pending | pending | no |
| `/patient/about` | `src/routes/_authed/patient/about.jsx` | patient | pending | pending | pending | no |
| `/patient/activities/$activityKey` | `src/routes/_authed/patient/activities.$activityKey.jsx` | patient | pending | pending | pending | no |
| `/patient/activities/index` | `src/routes/_authed/patient/activities.index.jsx` | patient | pending | pending | pending | no |
| `/patient/companion` | `src/routes/_authed/patient/companion.jsx` | patient | pending | pending | pending | no |
| `/patient/contacts` | `src/routes/_authed/patient/contacts.jsx` | patient | pending | pending | pending | no |
| `/patient/home-display` | `src/routes/_authed/patient/home-display.jsx` | patient | pending | pending | pending | no |
| `/patient/memories/$memoryId` | `src/routes/_authed/patient/memories.$memoryId.jsx` | patient | pending | pending | pending | no |
| `/patient/memories/index` | `src/routes/_authed/patient/memories.index.jsx` | patient | pending | pending | pending | no |
| `/patient/memories/new` | `src/routes/_authed/patient/memories.new.jsx` | patient | pending | pending | pending | no |
| `/patient/moments` | `src/routes/_authed/patient/moments.jsx` | patient | pending | pending | pending | no |
| `/patient/people` | `src/routes/_authed/patient/people.jsx` | patient | pending | pending | pending | no |
| `/patient/today` | `src/routes/_authed/patient/today.jsx` | patient | pending | pending | pending | no |
| `/patient/voice-checkin` | `src/routes/_authed/patient/voice-checkin.jsx` | patient | pending | pending | pending | no |
| `/patient` | `src/routes/_authed/patient.jsx` | patient | pending | pending | pending | no |
| `/features` | `src/routes/features.jsx` | public | pending | pending | pending | no |
| `/for-families` | `src/routes/for-families.jsx` | public | pending | pending | pending | no |
| `/forgot-password` | `src/routes/forgot-password.jsx` | public | pending | pending | pending | no |
| `/how-it-works` | `src/routes/how-it-works.jsx` | public | pending | pending | pending | no |
| `/` | `src/routes/index.jsx` | public | pending | pending | pending | no |
| `/login` | `src/routes/login.jsx` | public | pending | pending | pending | no |
| `/mfa` | `src/routes/mfa.jsx` | any signed-in | pending | pending | pending | no |
| `/oauth/consent` | `src/routes/oauth/consent.jsx` | public | pending | pending | pending | no |
| `/privacy` | `src/routes/privacy.jsx` | public | pending | pending | pending | no |
| `/register` | `src/routes/register.jsx` | public | pending | pending | pending | no |
| `/reset-password` | `src/routes/reset-password.jsx` | public | pending | pending | pending | no |
| `/terms` | `src/routes/terms.jsx` | public | pending | pending | pending | no |
| `/unsubscribe` | `src/routes/unsubscribe.jsx` | public | pending | pending | pending | no |
