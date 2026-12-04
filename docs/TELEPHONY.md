# Telephone check-ins — design only

Optional telephone check-ins are **not implemented**. No outbound call is made,
no telephony provider is chosen, and no secret exists for one. This document
records the product model so the work can be reviewed before anything is built.

## Why it is not built yet

An outbound call to a person living with dementia is a much higher-risk act than
an in-app prompt: it reaches them unprompted, on a device they may not expect,
and it records their voice. It must not ship without the approvals below.

## Blockers, each of which must be closed first

1. **Provider selection and cost approval** — a Base44-compatible telephony
   integration (or an approved HTTP provider) with a documented per-minute cost,
   number provisioning and regional availability. None has been selected.
2. **Explicit consent** — a `ConsentRecord` naming the person, the capacity under
   which consent is given (self, family representative, attorney), the scope
   ("telephone check-ins") and an easy withdrawal path. Without a current,
   unwithdrawn consent record, no call is placed.
3. **Calling hours, country restrictions, retry policy, opt-out** — calls only
   inside the person's local daytime window, never in quiet hours, a hard cap of
   one attempt per scheduled slot, no retry storms, and an immediate permanent
   stop on "not today" or any spoken opt-out.
4. **Recording consent and retention** — whether audio is recorded at all, for how
   long, where it is stored, who can hear it, and how it is deleted. The in-app
   check-in deliberately stores no audio today; a phone call would need an
   explicit decision.
5. **Emergency escalation policy** — what, if anything, happens if a call is
   answered by someone in distress. Nothing automated may claim to summon help.
6. **Clinical validation and regulatory review** — required if any voice signal
   were ever used for a health claim. The product makes no such claim, and the
   code contains no scoring of speech, pauses or voice characteristics.

## Intended product shape (once approved)

- The same three fixed, non-leading questions used in the in-app check-in.
- The person may end the call at any point by saying so; the call ends at once.
- A transcript, not a recording, is stored by default, alongside the same
  caregiver review, approval and "keep as a memory" steps that exist today.
- The caregiver schedule, quiet hours and the person's own opt-out apply
  unchanged: the phone channel is another way to offer the same check-in, never
  a second, quieter one.

## What exists today that this would reuse

- `CheckInSchedule` (enabled, time, days, quiet hours, patient opt-out).
- `ConsentRecord` for consent and withdrawal.
- `VoiceCheckIn` for the transcript, review and approval workflow.
- `notifyPerson` for preference-aware, non-sensitive caregiver notifications.
- `AuditLog` for consent changes, call attempts and reviews.
