# Feature audit

## Capability matrix — implementation inspection

| Capability | Status | Evidence / verification state |
| --- | --- | --- |
| Patient and caregiver onboarding | Implemented, untested in an authenticated Base44 environment | Dedicated authenticated routes and onboarding components exist. |
| Memory capture, photographs, voice notes and transcript review | Implemented, partially verified by code inspection | Memory functions validate bounded input; audio transcription returns text for review before persistence. |
| Patient-created recording transcription | Implemented and repaired | New memories now persist the authenticated `created_by_id`; the existing own-recording transcription check can therefore work for future patient memories. Legacy records without it remain editable only by a member with memory-edit permission. |
| Memory intelligence | Implemented, untested against AI gateway | Suggestions are scoped to one memory, bounded, and require explicit accept or dismissal. Similar-memory detection and people/place/date extraction are not present as separate reviewed suggestions. |
| Unified search | Partial | Memory-library search covers memory text, people, places and tags within the active care space. There is no combined memories/reminders/notes search route; “notes” are not a standalone entity. |
| Four-quadrant priority board | Implemented, locally verified by lint/build pending | The board now stores explicit urgency and importance, groups open work into four quadrants, retains completed items separately, and exposes a prefilled reminder flow. Existing records use a deterministic legacy-level fallback until edited. |
| Data export and erasure requests | Implemented, untested in Base44 environment | Export and request/review routes and server functions exist; real export storage and administrative completion need credentials/configuration to exercise. |
| Reminder lifecycle | Implemented, partially verified by code inspection | Server functions cover one-off/daily/weekly/monthly/custom recurrence, acknowledgement, snooze, dismissal, and archive. Scheduler delivery requires platform configuration and is not claimed as verified. |
| Offline and installation | Implemented, untested on a device | Offline copy and push-service-worker routes exist; cache isolation and device installation need browser/device tests. |

## Changes in this workstream

- Added `Memory.created_by_id` and populated it only from the authenticated server-function caller. This repairs patient-only transcription authorization for new records without granting legacy records to additional users.
- Added explicit `PriorityItem.is_urgent` and `PriorityItem.is_important` fields. Existing one-dimensional levels render with the fallback: `urgent` means urgent and important, `high` means important but not urgent, and `normal`/`low` mean neither. Editing a legacy item saves an explicit classification.
- Changed the caregiver board from status columns to the four requested quadrants. Completed work remains visible in its own section and can be reopened.
- Added a permission-aware “create reminder” action that opens the normal reminder confirmation form with the priority item's title and detail prefilled; the caregiver still chooses the final timing and recurrence.

## Test limitations

- No Base44-linked synthetic account, scheduler, AI gateway, or device/browser test environment was available in this worktree. No claims of end-to-end success are made here.
- `npm run build` completed successfully, with expected warnings that local Base44 app configuration is absent. `npm run lint` is blocked by a pre-existing configuration error in `PatientVoiceRecorder.jsx`: ESLint cannot find `jsx-a11y/media-has-caption`. The changed files pass targeted ESLint.
