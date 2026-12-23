# Adaptive experience — route inventory

Generated from `src/routes/**` on the branch `release/adaptive-experience`, then
annotated after the three device workstreams merged (`15dddc1`).

**Mobile / Tablet / Desktop** — `tuned` means this route's own file, or a component only
it uses, was changed for adaptive layout in this release. `shell` means the route was not
touched and inherits its responsive behaviour from its shell (`AppShell`, `PatientShell`,
`ContributorShell`, `MarketingShell`, `AuthLayout`) plus the shared `DialogContent` bottom
sheet and the safe-area utilities. `shell` is a layout claim, not a verification claim.

**Verified** — what was actually observed. `emulated, 12 viewports` means the route was
loaded in headless Chrome at 320/360/390/430/600/768/820/1180(landscape)/1280/1440/1920/2560
with zero horizontal overflow and zero hydration or page errors. `no` means nobody has
looked at it on any device: every authenticated route is in that state, because the Base44
session does not survive a fresh browser launch and nobody signed in during this release.

Method and limits: [responsive-regression-report.md](responsive-regression-report.md).
What this blocks: [adaptive-release-readiness.md](adaptive-release-readiness.md).

61 page routes. API routes under `src/routes/api/` are excluded: they render nothing.
| Route | Component | Role | Mobile | Tablet | Desktop | Verified |
| --- | --- | --- | --- | --- | --- | --- |
| `/accept-invitation` | `src/routes/_authed/accept-invitation.jsx` | any signed-in | tuned | tuned | tuned | no |
| `/admin/activity` | `src/routes/_authed/admin/activity.jsx` | admin | tuned | tuned | tuned | no |
| `/admin/erasure` | `src/routes/_authed/admin/erasure.jsx` | admin | shell | shell | shell | no |
| `/admin/platform` | `src/routes/_authed/admin/platform.jsx` | admin | tuned | tuned | tuned | no |
| `/admin/provisioning` | `src/routes/_authed/admin/provisioning.jsx` | admin | tuned | tuned | tuned | no |
| `/admin/users` | `src/routes/_authed/admin/users.jsx` | admin | tuned | tuned | tuned | no |
| `/admin` | `src/routes/_authed/admin.jsx` | admin | tuned | tuned | tuned | no |
| `/caregiver/activity` | `src/routes/_authed/caregiver/activity.jsx` | caregiver | shell | shell | shell | no |
| `/caregiver/archived` | `src/routes/_authed/caregiver/archived.jsx` | caregiver | shell | shell | shell | no |
| `/caregiver/care-observations` | `src/routes/_authed/caregiver/care-observations.jsx` | caregiver | shell | shell | shell | no |
| `/caregiver/checkins` | `src/routes/_authed/caregiver/checkins.jsx` | caregiver | shell | shell | shell | no |
| `/caregiver/contacts` | `src/routes/_authed/caregiver/contacts.jsx` | caregiver | shell | shell | shell | no |
| `/caregiver/dashboard` | `src/routes/_authed/caregiver/dashboard.jsx` | caregiver | shell | shell | shell | no |
| `/caregiver/engagement` | `src/routes/_authed/caregiver/engagement.jsx` | caregiver | shell | shell | shell | no |
| `/caregiver/health` | `src/routes/_authed/caregiver/health.jsx` | caregiver | shell | shell | shell | no |
| `/caregiver/invitations` | `src/routes/_authed/caregiver/invitations.jsx` | caregiver | shell | shell | shell | no |
| `/caregiver/memories/$memoryId` | `src/routes/_authed/caregiver/memories.$memoryId.jsx` | caregiver | shell | shell | shell | no |
| `/caregiver/memories/index` | `src/routes/_authed/caregiver/memories.index.jsx` | caregiver | shell | shell | shell | no |
| `/caregiver/permissions` | `src/routes/_authed/caregiver/permissions.jsx` | caregiver | shell | shell | shell | no |
| `/caregiver/priority` | `src/routes/_authed/caregiver/priority.jsx` | caregiver | shell | shell | shell | no |
| `/caregiver/profile` | `src/routes/_authed/caregiver/profile.jsx` | caregiver | shell | shell | shell | no |
| `/caregiver/reminders` | `src/routes/_authed/caregiver/reminders.jsx` | caregiver | shell | shell | shell | no |
| `/caregiver/responsibilities` | `src/routes/_authed/caregiver/responsibilities.jsx` | caregiver | shell | shell | shell | no |
| `/caregiver/review` | `src/routes/_authed/caregiver/review.jsx` | caregiver | shell | shell | shell | no |
| `/caregiver/routines` | `src/routes/_authed/caregiver/routines.jsx` | caregiver | shell | shell | shell | no |
| `/caregiver/search` | `src/routes/_authed/caregiver/search.jsx` | caregiver | shell | shell | shell | no |
| `/caregiver/settings` | `src/routes/_authed/caregiver/settings.jsx` | caregiver | shell | shell | shell | no |
| `/caregiver/trends` | `src/routes/_authed/caregiver/trends.jsx` | caregiver | shell | shell | shell | no |
| `/caregiver/voice-checkins` | `src/routes/_authed/caregiver/voice-checkins.jsx` | caregiver | shell | shell | shell | no |
| `/caregiver` | `src/routes/_authed/caregiver.jsx` | caregiver | shell | shell | shell | no |
| `/contribute/` | `src/routes/_authed/contribute/index.jsx` | contributor | tuned | tuned | tuned | no |
| `/contribute` | `src/routes/_authed/contribute.jsx` | contributor | shell | shell | shell | no |
| `/data` | `src/routes/_authed/data.jsx` | any signed-in | tuned | tuned | tuned | no |
| `/onboarding` | `src/routes/_authed/onboarding.jsx` | any signed-in | shell | shell | shell | no |
| `/patient/about` | `src/routes/_authed/patient/about.jsx` | patient | shell | shell | shell | no |
| `/patient/activities/$activityKey` | `src/routes/_authed/patient/activities.$activityKey.jsx` | patient | shell | shell | shell | no |
| `/patient/activities/index` | `src/routes/_authed/patient/activities.index.jsx` | patient | tuned | tuned | tuned | no |
| `/patient/companion` | `src/routes/_authed/patient/companion.jsx` | patient | shell | shell | shell | no |
| `/patient/contacts` | `src/routes/_authed/patient/contacts.jsx` | patient | shell | shell | shell | no |
| `/patient/home-display` | `src/routes/_authed/patient/home-display.jsx` | patient | tuned | tuned | tuned | no |
| `/patient/memories/$memoryId` | `src/routes/_authed/patient/memories.$memoryId.jsx` | patient | shell | shell | shell | no |
| `/patient/memories/index` | `src/routes/_authed/patient/memories.index.jsx` | patient | tuned | tuned | tuned | no |
| `/patient/memories/new` | `src/routes/_authed/patient/memories.new.jsx` | patient | shell | shell | shell | no |
| `/patient/moments` | `src/routes/_authed/patient/moments.jsx` | patient | tuned | tuned | tuned | no |
| `/patient/people` | `src/routes/_authed/patient/people.jsx` | patient | tuned | tuned | tuned | no |
| `/patient/today` | `src/routes/_authed/patient/today.jsx` | patient | tuned | tuned | tuned | no |
| `/patient/voice-checkin` | `src/routes/_authed/patient/voice-checkin.jsx` | patient | shell | shell | shell | no |
| `/patient` | `src/routes/_authed/patient.jsx` | patient | shell | shell | shell | no |
| `/features` | `src/routes/features.jsx` | public | shell | shell | shell | emulated, 12 viewports |
| `/for-families` | `src/routes/for-families.jsx` | public | shell | shell | shell | emulated, 12 viewports |
| `/forgot-password` | `src/routes/forgot-password.jsx` | public | shell | shell | shell | emulated, 12 viewports |
| `/how-it-works` | `src/routes/how-it-works.jsx` | public | shell | shell | shell | emulated, 12 viewports |
| `/` | `src/routes/index.jsx` | public | tuned | tuned | tuned | emulated, 12 viewports |
| `/login` | `src/routes/login.jsx` | public | shell | shell | shell | emulated, 12 viewports |
| `/mfa` | `src/routes/mfa.jsx` | any signed-in | shell | shell | shell | no |
| `/oauth/consent` | `src/routes/oauth/consent.jsx` | public | shell | shell | shell | emulated, 12 viewports |
| `/privacy` | `src/routes/privacy.jsx` | public | tuned | tuned | tuned | emulated, 12 viewports |
| `/register` | `src/routes/register.jsx` | public | shell | shell | shell | emulated, 12 viewports |
| `/reset-password` | `src/routes/reset-password.jsx` | public | shell | shell | shell | emulated, 12 viewports |
| `/terms` | `src/routes/terms.jsx` | public | shell | shell | shell | emulated, 12 viewports |
| `/unsubscribe` | `src/routes/unsubscribe.jsx` | public | tuned | tuned | tuned | emulated, 12 viewports |
