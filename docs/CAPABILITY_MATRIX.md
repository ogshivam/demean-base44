# Capability matrix — Gentle Check-ins, Narration & Family Connection

What is built, what is partial, and what is blocked by configuration. Nothing here
claims a capability that has not been verified.

| # | Capability | State | Notes |
|---|---|---|---|
| 1.1 | Per-care-space notification preferences (types, quiet hours, pause) | Complete | `NotificationPreference`, stored per user per care space; enforced server-side in `notifyPerson`. |
| 1.2 | Quiet-hours enforcement | Complete | Wrap-past-midnight aware, evaluated in the care space's own timezone. |
| 1.3 | Generic, non-sensitive notification copy | Complete | Reminder dispatch and check-in prompts never include memory text, names, transcripts or medicine names. |
| 1.4 | Notification intent + delivery logging | Complete | `Notification` rows record intent; `PushSubscription.last_sent_at` / `last_error` record outcome. No content logged. |
| 1.5 | Web push delivery to a real device | **Partial — device verification required** | VAPID secret is configured; delivery works only after the person enables notifications on their own device. Not verified end-to-end on hardware in this environment. |
| 1.6 | Scheduled check-in prompt (push at the chosen time) | **Blocked — scheduler** | The prompt, schedule and copy exist. Recurring scheduled workflows need a plan with the scheduler enabled; until then the prompt appears when the person opens Today. |
| 2.1 | "Listen to this memory" with a natural voice | Complete | `narrateMemory` (permission checked, title + body only, 900-character bound) with device-voice fallback. |
| 2.2 | Playback speed, replay, stop, transcript on screen | Complete | 0.8× / 1× / 1.2×, again, stop, "show the words". |
| 2.3 | Unsupported-browser state | Complete | Falls back to the device voice, then to a plain explanation. |
| 2.4 | Relative's cloned voice | **Blocked by policy** | Deliberately not implemented: requires a separate consent and voice-cloning policy. |
| 3.1 | Patient voice check-in (speak or type) | Complete | Browser microphone via `useSpeechRecognition`; three fixed, non-leading questions. |
| 3.2 | Review before saving, delete before submission | Complete | Review screen edits every answer; "Delete everything" and "Not today" both leave nothing behind. |
| 3.3 | Audio recording retained | **Not enabled** | Only the transcript is kept. Retaining audio needs a retention policy decision; nothing is stored today. |
| 3.4 | Caregiver review: transcript, draft summary, approval, keep-as-memory, note | Complete | Draft summary is labelled "AI draft summary" and requires explicit approval. |
| 3.5 | Caregiver-configurable schedule, active days, quiet hours, patient opt-out | Complete | `CheckInSchedule`; the patient's own opt-out always wins over the caregiver's schedule. |
| 3.6 | Outbound telephone check-ins | **Blocked — see `docs/TELEPHONY.md`** | Design only. No telephony provider selected, no consent policy, no secrets. |
| 4.1 | Care engagement observations (counts vs own baseline) | Complete | Check-ins completed / set aside, open follow-ups, routines not marked, shared daily check-ins. |
| 4.2 | Explainability, dismissal, caregiver context | Complete | Every observation shows exactly what it was counted from and can be dismissed or annotated. |
| 4.3 | Clinical scoring, risk prediction, automated escalation | **Never built, by design** | No scores, no labels, no automatic messages. |
| 6.1 | Server-side authorization and care-space isolation | Complete | Every function resolves the care space from the signed-in membership; nothing is taken from the client. |
| 6.2 | Audit trail for consent, check-ins, review, follow-up | Complete | `check_in_saved`, `check_in_skipped`, `check_in_opt_in/out`, `check_in_schedule_updated`, `check_in_summary_drafted/approved`, `check_in_kept_as_memory`, `notification_preferences_updated`. |
| 6.3 | Accessibility (keyboard, labels, focus, contrast, large text, reduced motion, large targets) | Complete | Patient surfaces use ≥2.75–4rem targets, visible focus rings, text labels beside every state, and motion-safe animation only. |
| 7.1 | AI suggestions fed by check-ins | Complete | The caregiver briefing now counts check-ins, skipped check-ins and requests for help as observations. |

## Verification performed

- Schema round-trip for all four new entities (create → read → delete), with no
  records left behind.
- All new and changed modules parse and bundle cleanly.
- Authorization paths reviewed: patient-only capture, caregiver review, owner
  opt-out override, care-space scoping on every lookup.

## Verification still owed

- Push delivery on a real iPhone and Android device (permission prompt, quiet
  hours, locked-screen preview).
- Speech generation quality and cost on the production plan.
- Automated test suite for authorization, isolation, consent withdrawal and
  opt-out. There is no test runner wired into this app yet, so these were
  reviewed and smoke-tested by hand rather than automated.
