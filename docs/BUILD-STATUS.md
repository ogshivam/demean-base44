# Build status, plan, and who does what

Two things live here: the honest inventory of the app as it stands, and the
boundary between what a coding agent may change in this repository and what only
Base44 can change without breaking the live app. The next phase itself is specified
in `docs/PRD-COMPANION-AGENT.md`.

---

## A. What is built

| Area | State | What actually works |
|---|---|---|
| Care spaces & onboarding | Built | One patient per space, family-owned; onboarding, space switching, per-space settings. |
| People & access | Built | Roles owner / caregiver / contributor / patient, invitations with grants, per-resource permission grants, grant history, patient login card, consent records. |
| Memory library | Built | Create/edit, photographs, voice notes with transcript review before saving, tags / people / place / era, search within the space, patient vs caregiver-only visibility, archive & restore. |
| People cards | Built | Photo and a recorded voice cue per relative. **Not** "patient only" as this row used to claim: `listCircle` has no role gate and `listMembers` returns the same signed photo and voice URLs to caregivers (`src/lib/fns/access.js:309,379`). Email addresses now go only to owner and caregiver. |
| Today (patient) | Built | Now / Next / Later buckets, routine done / later / ask for help, memory of the day, daily check-in, read-only offline copy. |
| Routines | Built | Steps, days, times, optional link to a memory, per-day completion log. |
| Reminders | Built (delivery partial) | One-off and recurring, acknowledge / snooze / dismiss, natural-language creation. Delivery needs the platform scheduler. |
| Priority board | Built | Four quadrants (urgent × important), drag and drop with optimistic updates, owner and due date. The reminder link is weaker than it sounds: `related_reminder_id` is accepted and stored by `createPriorityItem` (`src/lib/fns/priority.js:119`) but no screen ever populates it — "create a reminder" prefills a title and never writes the new reminder's id back, so in practice a board item and its reminder are not linked. |
| Family stories | Built | Contributor submits with photos/audio → caregiver returns, rejects or approves → approved story becomes a memory, with notes and audit. Reviewers are notified on submission, and a returned story can be resubmitted, which puts it back to `needs_review` (`src/lib/fns/stories.js:79,130,188`). |
| Voice check-ins | Built | Patient speaks or types three fixed questions, reviews and can delete before saving, opt-out always wins; caregiver queue with an AI draft summary that must be approved, and "keep as a memory". |
| Notifications | Built (push partial) | Per-person, per-space preferences, quiet hours, patient pause, generic copy with no memory text, intent and delivery logging. Real-device push not yet verified. |
| AI | Built | Caregiver daily briefing, routine advice, memory organisation suggestions — all grounded in the space's own records, cached, no medical claims. Every endpoint that spends the owner's credits is now capped per person per hour, and the daily insight budget counts per person rather than per care space, so one heavy reader cannot spend the family's whole day. |
| Narration | Built | "Listen to this memory" with speed, replay, stop, transcript, device-voice fallback. Capped per person per hour in its own `narration` job type, so listening does not eat the budget for writing a recording down. |
| Care engagement | Built | Factual counts of check-ins, follow-ups, routines not marked, shared check-ins; dismiss and annotate. |
| Moments (patient) | Built | Pinned, on-this-date and newest memories one at a time; nothing moves until "Play slowly"; caregiver pin / keep-out per memory. |
| Care trends | Built | Eight weeks of routines done, check-ins, chats and memories added. The counts are complete; the records behind each week are capped at 24 (`RECORDS_PER_WEEK`, `src/lib/fns/trends.js:9`), so a busy week shows the first 24 rather than all of them. |
| Companion (voice + text) | Built; spoken call works, tools do not | One persona for the spoken call and the written answer; consent gate, captions, save-to-review. The spoken call carries the care space's records in its opening message, because the MCP tool set has never been reachable - see `docs/COMPANION-AGENT-PLAN.md` §11. |
| Data rights | Built, proven end to end | Export and erasure request → review → approve → wipe, with audit. Exercised for real on 2026-12-10 against a disposable care space: the export produced a downloadable 11-file zip from real storage, and the erasure took every content count to zero (`1 checkins, 3 memories, 2 notifications, 1 insights, 1 profile, 1 exports, 1 voiceCheckins, 2 agentSessions, 1 aiJobs, 1 members`). The space survives as an archived tombstone named "Erased care space", and the only audit rows left are the four describing the erasure itself. |
| Admin | Built | Users, activity, platform status, provisioning, erasure review. |
| Security & isolation | Built | Server-side access helpers, care-space scoping on every function, RLS on entities closed (all access via server functions), audit log, private file signing. |
| Accessibility | Partial | Large targets, focus rings, reduced-motion and text labels beside every state are app-wide. High-contrast and text-size modes are **patient screens only**: the controls live under `PatientDisplayProvider`, mounted solely in `src/components/app/PatientShell.jsx:29` and stripped on leaving, so a caregiver, contributor or admin has neither. Never checked with a screen reader or a contrast meter — claimed, not measured. |
| Unified search | Built | One box across memories, reminders, routines and people, permission-aware per resource; a patient's search never reaches a caregiver-only memory. |
| Suggestions | Built | Tags, the people and place a memory names, a date it states, or **a daily reminder** — each proposed, never applied without a caregiver's confirmation. The fourth kind creates a `Reminder`, not a routine (`src/lib/fns/suggestions.js:280`); this row and a code comment beside it both said routine, and both were wrong. |
| Localisation | Built | `en`, `hi`, `mr` at 832 keys each, identical key order, placeholders verified identical across the three. Every patient screen is covered, including the companion's own topic prompts and fallback answers, which the server used to build in English. Caregiver screens are covered except the auth and MFA flow (`src/components/auth/*`, 15 files with no `lib/language` import at all) and the two error boundaries. The Hindi and Marathi were written by a model and want a native speaker's pass before launch. |
| Offline | Partial | Read-only cached copy and push service worker; no write reconciliation. |

## B. What is not built, or not finished

| Gap | Why it is not done | Blocked by |
|---|---|---|
| Scheduled delivery (reminders, check-in prompts) | **This row was wrong.** `base44/workflows/DeliverDueReminders.jsonc` carries `*/5 * * * *` and the rows show it firing: notices written at 03:00:26, 02:31:10 on 12-10 and 15:01:19, 14:30:39 on 12-09, at reminder times nobody was sitting at a keyboard for. Treat scheduled delivery as working; what is unconfirmed is only whether the three workflows show as enabled in the builder. | Nothing — confirm in the builder |
| Push on a real device | Cannot be verified from the build environment | A phone test |
| Outbound telephone check-ins | Design only, no provider, no consent policy | `docs/TELEPHONY.md` |
| Relative voice cloning | Deliberately not built | Consent & cloning policy |
| Retained audio of check-ins | Only the transcript is kept | Retention policy |
| ~~Spoken companion's tool set~~ **Done 2026-12-10** | The MCP server is set up in the builder and the four tools work. `companion_mark_done` was driven end to end by speech - the audit log recorded `reminder.acknowledged` 29 seconds into a call and the family were notified; the other three were exercised against the live endpoints. The row's old claim that naming the profile "killed the call outright" was wrong: the tool-list `424` is non-fatal and the session survives it. | Nothing |

## C. The plan

**Phase 4 — One companion** (`docs/PRD-COMPANION-AGENT.md`, four slices)
1. Agent foundation: persona, instructions, tool set, live-voice profile, session record.
2. Tap to talk: patient card, call hook, captions, consent gate, save → review queue.
3. Invitation and memory moments: push copy, deep link, slideshow, pin/exclude.
4. Family view: trend function, charts, expand-to-records, briefing wording guard.

**Phase 5 — Hardening**
Scheduler enabled and scheduled delivery verified; push verified on iOS and
Android; export and erasure exercised against real storage; a test runner in CI
covering authorisation, isolation, consent withdrawal and opt-out; full Hindi and
Marathi copy.

**Phase 6 — Pilot**
`PILOT.md` checklists, a real family, and a written record of what was measured.

---

## D. Who does what

The repository is shared with a coding agent through GitHub sync: anything it
commits lands in this app. That is why the boundary below is by **risk**, not by
how hard the code is.

### D1. Only Base44 — the coding agent must not touch these

| Area | Files / platform | Why it breaks if an agent changes it |
|---|---|---|
| Entity schemas and access rules | `base44/entities/*.jsonc` | The schema is the live database's shape and its row-level rules. A wrong rule silently locks real families out of their own memories, or opens them to any signed-in user. There is no error to catch in review. |
| In-app agent + live-voice profile | `base44/mcp/config.json` (there is no `base44/agents/` directory; this row named one for months) | Platform configuration with stable ids and permission grants. A changed profile id points the app's voice code at nothing. |
| Secrets and credentials | VAPID keys, dispatch secret, any new provider key | Never in the repo. Set through the platform, read only in server code. |
| Scheduled jobs / workflows | Reminder dispatch, check-in prompts, invitation and moment pushes | Platform-owned scheduling, plan-gated. Not creatable from the repository. |
| Authentication, users, publishing, domains | Login providers, MFA, invites, roles, publish, custom domain | Platform settings. Changing them from code is not possible and from chat it is a dashboard action. |
| Server functions that enforce access or spend credits | `src/lib/fns/*`, `src/lib/server/*`, `src/routes/api/*` | These decide who may read what and are the only place credits are spent. They must be reviewed against live data and access rules; an agent cannot run them. |
| Data migrations, backfills, export/erasure completion | scripts, admin flows | Touch real family records. |
| Anything only provable at runtime | push delivery, deep links, voice sessions, published host | Needs the preview or a device, not a commit. |

### D2. The coding agent can do these freely

- Presentational components and their own new route files, taking data as props.
- Copy, tone, and localisation strings (add every new key in `en`, `hi` and `mr`).
- Layout, spacing, responsive behaviour, keyboard and screen-reader fixes that do
  not change what a screen does.
- The slideshow and chart *rendering*, given a data shape agreed in the PRD.
- Empty, loading and error states for those new components.
- Refactors inside one feature folder that touch no server function, schema or
  shared shell.
- Unit tests for pure helpers (dates, recurrence, formatting, permissions maths).
- Documentation.

### D3. The agent may draft, Base44 verifies before merge

- New server functions in `src/lib/fns/*` and server routes in `src/routes/api/*`.
- Any change that imports an access helper, calls AI, or sends a notification.
- New shared UI: `AppShell`, `PatientShell`, `Brand`, design tokens, global CSS.
- Anything adding a dependency — the agent proposes, the platform installs it.

### D4. Hard guardrails for the coding agent (paste into its instructions)

1. Treat `base44/mcp/` and `base44/workflows/` as platform configuration: read them, change them only deliberately. `base44/entities/` is editable and deploys from this repo - a `narration` value was added to `AIJob.job_type` on 2026-12-10 - but a field other code reads is not a safe thing to rename. (`base44/agents/` does not exist.)
2. Never edit `vite.config.js`, `package.json`, `src/routeTree.gen.ts`, `src/start.js`, `src/routes/__root.jsx` structure, or the auth routes.
3. No new npm packages, no UI library other than the existing shadcn set, no new fonts.
4. Styling through the tokens in `src/index.css` and the mapped Tailwind classes only — no hex values, no inline colours.
5. Every user-visible string goes through `src/lib/language.jsx` with `en`, `hi`, `mr`.
6. New screens are new route files under the existing `_authed/patient` or `_authed/caregiver` folders — never a tab inside an existing page.
7. Patient screens keep the accessibility floor: targets ≥ 44 px, focus visible, text label beside every state, reduced motion respected.
8. No `console.log` of care data; no storing memory text, names or transcripts in local storage or in URLs.
9. One feature per branch, PR description naming the PRD slice, and a note of anything it could not verify.
10. If a change seems to need a schema field, a secret, a workflow or a new package: stop and hand it back instead of working around it.

### D5. Order of operations (so the two never collide)

1. **I go first on platform ground** — new entity fields, the agent config, the
   voice profile, the session server functions, and the exact data shape each new
   component receives.
2. **The coding agent builds the UI against that shape** — slideshow, trend
   charts, the talking card, copy and localisation.
3. **I verify and wire** — permissions, credits, push, scheduler, device test, and
   only then publish.

### D6. Definition of done for any agent PR

Bundles cleanly; no new dependency; strings in three languages; keyboard-operable;
works with reduced motion and high contrast; no care data in logs or URLs; the
screen has an empty state; and a one-line note of what was not verified.
