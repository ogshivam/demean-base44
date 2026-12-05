# PRD — One companion: a single agent, its voice, and the family's view

Status: proposed · Owner of platform parts: Base44 · Owner of UI parts: coding agent (see
`docs/BUILD-STATUS.md` for the split) · Depends on: phase 3 (voice check-ins) shipped

## 1. The idea in one paragraph

Today Demean has voice to text, text to voice, and AI suggestions in three separate
places. This phase makes them **one agent with one personality** that the person
being cared for can simply *tap and talk to* — no menu, no form. The same agent
opens the conversation when a push notification invites them in, remembers what
the family has put in the care space (memories, people, routines, today's plan),
and turns the conversation into the same consented check-in the caregiver already
reviews. Nothing new is invented for speech: the platform's live voice runs the
call, the existing narration voice reads memories, the existing transcript review
saves what the person approves. On the caregiver side, the same records that feed
"Care engagement" today become **trends over time** — this month against this
space's own last month, never a score, never a prediction.

## 2. What already exists and is reused (no new framework)

| Existing piece | Reused for |
|---|---|
| Platform live voice (WebRTC, agent behind it, tools = app data) | The spoken conversation itself. Audio never touches our servers; the agent answers from the care space through an MCP profile. |
| `GenerateSpeech` / `narrateMemory` | "Listen to this memory" stays as is; the agent's spoken answers come from live voice, not from stored audio. |
| `useSpeechRecognition` + `VoiceCheckInFlow` | The typed/spoken fallback when a live call is unavailable, and the save-and-review path. |
| `VoiceCheckIn` + caregiver review queue | The durable record of a conversation. A live call only becomes a check-in if the person approves the summary. |
| `NotificationPreference` + `notifyPerson` + push | The invitation to talk, with quiet hours and generic copy. |
| `Memory`, `MemoryAsset`, `Member` | What the agent may talk about; people cards and photos for the slideshow. |
| `Routine`, `RoutineLog`, `CheckIn` | Today's plan and the factual counts behind the caregiver trends. |
| Access helpers + audit log | Every agent action runs as the signed-in person, inside their care space, and is audited. |

## 3. The agent

- **One name, one voice, one instruction set.** Proposed persona: *Ada* — warm,
  unhurried, short sentences, never claims to be a person, never gives medical
  advice, hands anything it cannot answer to "I'll tell your family".
- **One tool set, two doors.** The same instructions and the same server-route
  tools serve both modalities: the live voice profile (voice) and an in-app agent
  conversation (text, and the fallback when a call cannot connect). If a tool is
  added, it is added in both places in the same change — drift between the two is
  the one real risk of this design.
- **What it may read:** memories marked visible to the patient, the people cards,
  today's routines and reminders, the last few days of the person's own check-ins.
- **What it may write:** nothing directly. It can *propose* a check-in summary;
  the person approves it before anything is stored. It cannot delete, archive,
  invite, or change settings.
- **What it must never do:** diagnose, score, predict, name medicines, discuss
  other care spaces, or reveal one family member's private note to the patient.

## 4. Feature A — Tap to talk (patient surface)

**Story.** On Today, one large card: "Talk with Ada" (a microphone mark, 2 lines of
text, no smaller than the other patient actions). Tap → microphone permission (once)
→ Ada greets them by name and asks how the day is going. They can interrupt her at
any time; her replies are two or three sentences. Captions appear under the button
so a person with hearing loss can follow. A single "Finish" ends it.

**Rules.**
- Consent first: before the very first call the caregiver confirms the family has
  agreed to voice conversations, and the person can turn it off in their own
  settings. Turning it off also disables the invitation (Feature B).
- One call at a time; the button disables while connecting.
- Ends after 30 minutes or 2 minutes of silence; the screen says the call ended and
  offers a new one.
- If the microphone is denied, the same card offers the typed conversation instead
  (the existing check-in flow) — never a broken button.
- After the call: "Would you like to keep what we talked about?" → the existing
  review screen → save (shared or private) → appears in the caregiver review queue.
  If they say no, nothing is stored except the call's duration.
- Cost is the owner's: voice minutes plus the agent's model usage bill to the
  workspace's credits. The caregiver settings page states this in one line.

**Acceptance.** A person who has never seen the app can start a spoken
conversation from Today in one tap; interrupting works; captions show; a saved
conversation appears in the caregiver review queue with a draft summary that
requires approval; a denied microphone shows the typed alternative; a disabled
toggle hides the card entirely.

## 5. Feature B — The invitation to talk (proactive, in-app only)

**Story.** At the time the caregiver chose, and only if the person has opted in, a
push arrives: *"Ada would like to say hello for a minute."* Opening it lands
directly on the talking card, which is already greeting them.

**Rules.**
- Reuses the existing scheduler path and `NotificationPreference` (types, quiet
  hours, patient pause). Maximum one invitation per day.
- Copy carries no memory text, no names of medicines, no transcript.
- If the person does not open it, nothing is retried that day and the caregiver
  sees "invited, not opened" as a plain count — not as a concern.
- **No telephone calls.** Outbound calling to a real phone number stays out of
  scope (`docs/TELEPHONY.md`); "we call them" here means the app opens the
  conversation, on the device they already use.
- Blocked today: recurring scheduled delivery needs the platform scheduler
  (plan-dependent). Until then the invitation appears the next time the person
  opens Today, and the settings page says so.

**Acceptance.** With the scheduler enabled, an invitation arrives at the chosen
time, opens the card, and is logged once; with quiet hours active it does not
arrive; with the patient's pause on it never arrives; the caregiver page shows the
count of invitations sent and opened.

## 6. Feature C — Memory moments ("this was the day")

**Story.** Like the phone gallery's "this day, years ago": the person opens Today
and, instead of a single still memory, a small slideshow of two to four memories
with their photographs — each one on screen for long enough to read, with an
optional "read it to me" using the existing narration voice. A push can invite
them to it at a chosen time ("A memory from this day is waiting").

**Rules.**
- Only memories the patient may see, with a cover image first; no invented dates.
- Matching is by calendar day (month + day) in the care space's timezone; if there
  is no match, fall back to the most recently added memories, and if there are
  fewer than two, show the single memory card we already have (no empty slideshow).
- The caregiver can pin a specific memory to today's moment, and can exclude one.
- Motion respects reduced motion: a static stacked view with next/previous instead
  of auto-advance.
- A push for a moment is one per day at most and obeys the same quiet hours.

**Acceptance.** A space with two memories dated the same calendar day shows both;
a space with none shows the existing card; the slideshow is fully operable by
keyboard and by two large buttons; the narration reads each caption; pinning a
memory changes what appears the next day.

## 7. Feature D — The family's view (caregiver trends)

**Story.** "Care engagement" today answers *what happened*. This adds *how it is
going*: four plain trend lines over the last eight weeks — conversations had,
check-ins saved, routines marked done, memories opened — each compared with the
same care space's own previous four weeks. Wording is factual: "routines marked
done: 18 this week, 12 in the week of 12 October". No score, no colour that reads
as good/bad, no prediction, no comparison with other families.

**Rules.**
- Every number is a count of records the caregiver may already see, and each is
  expandable to the records behind it.
- No clinical interpretation anywhere, including in the AI briefing: the briefing
  may say "fewer routines were marked this week", never "she may be declining".
- Benchmarking is against the space's own baseline only. A missing week shows as a
  gap, not a zero.
- Dismissal/notes from the existing observations carry over.

**Acceptance.** With eight weeks of synthetic records the chart matches a hand
count; a week with no records renders as a gap; expanding a point lists the exact
records; the AI briefing never introduces a word from a banned list (score, risk,
decline, dementia stage, medicine).

## 8. Data model changes (small on purpose)

| Entity | Change | Why |
|---|---|---|
| `AgentSession` (new) | care_space_id, member_id, mode (voice / text), started_at, ended_at, saved_check_in_id, error | Cost and visibility record of every call; ties a call to the check-in it produced. No transcript, no audio. |
| `MemoryMoment` (new, optional) | care_space_id, memory_id, on_date, pinned_by_name, excluded | Only for caregiver pinning/exclusion; otherwise moments are computed. |
| `VoiceCheckIn` | + source (`live_call` / `typed`) | Lets the review queue show where a summary came from. |
| `CheckInSchedule` | + invite_enabled, moment_time | The invitation and the moment push share the existing schedule row. |

No new entity holds conversation text. Nothing stores audio.

## 9. Safety and privacy guardrails (non-negotiable)

1. The agent speaks as an AI when asked, and never as a deceased relative or a
   real person.
2. No medical, legal or financial advice; no medicine names or dosages.
3. A person saying they feel unwell, frightened or unsafe produces one calm reply
   and an **offer** to tell the family — never an automatic alert, never a 911
   call. The caregiver sees it only if the person saves the check-in.
4. Raw audio and full transcripts are not retained. Only an approved summary.
5. Every call runs as the signed-in person; the agent's tools inherit their
   access rules. A caregiver never speaks to the agent as the patient.
6. Turning the feature off (patient or owner) removes the card, the invitation and
   the moment push immediately.

## 10. Slices (each shippable alone)

1. **Agent foundation** — persona, instructions, tool set, live-voice profile, the
   session server functions, `AgentSession` + audit. Behind a caregiver toggle,
   invisible until slice 2.
2. **Tap to talk** — patient card, call hook, captions, consent gate, save →
   review queue, typed fallback.
3. **Invitation + moments** — push copy, deep link, scheduler wiring (blocked by
   plan), the slideshow, pin/exclude.
4. **Family view** — trend function, charts, expand-to-records, briefing wording
   guard.

## 11. Out of scope (stated so nobody builds it)

Outbound telephone calls, voice cloning of relatives, retained audio, clinical
scores or risk prediction, automatic escalation to emergency services, WhatsApp or
Telegram channels for the patient agent, and any agent access from a caregiver's
account into the patient's conversation.

## 12. What shipped in this build

Slices 1 and 2 of §10 are in the app. Everything below was reviewed in code and
bundles cleanly; nothing here claims a device or billing test that was not run.

| Piece | State | Notes |
|---|---|---|
| One persona for both doors | Built | `src/lib/companion-persona.js` holds the name, the truth rules, the spoken persona and the agent's tool rules. The written answer (`askCompanion`) now builds its prompt from the same rules, so the voice and the text cannot drift into two helpers. |
| Live voice profile | Built | `base44/mcp/config.json` holds one profile, "Companion voice": every entity is excluded and the only tool is `companion_context`. Saving a check-in is never a voice action. |
| Companion context tool | Built, exercised | `GET /api/companion/context` returns the preferred name, active people, today's routines and up to eight patient-visible memories for the caller's own care space. Verified against live data: it answered with that space's routines and memories. |
| Session record | Built | `AgentSession` (mode, start, end, duration, saved check-in, error). No transcript and no audio are stored on it. |
| Tap to talk | Built, needs a real device test | `CompanionCallCard` on Today opens `CompanionCallPanel`: consent screen, connecting, live captions from the session's transcript events, mute, finish, and "Keep it / Don't keep it". The audio element stays mounted for the whole call so the voice is not lost when the screen changes. |
| Consent gate | Built | `CheckInSchedule.voice_enabled` is the family's consent, set from the caregiver's care-space settings. The card only appears when it is on, the person has not opted out, and the platform's voice session is actually available. |
| Save to review | Built | `saveCompanionConversation` writes a `VoiceCheckIn` with `source: live_call`, which lands in the existing caregiver review queue. |
| Typed fallback | Built | "Ask in writing" stays available from the call screen and the Today card. |

**Blocked or not yet verified.** The call itself needs a real microphone and a
device test; voice minutes and the agent's model usage bill to the workspace
credits; the profile is published with the app, so the live app serves it after the
next publish while the preview serves the draft.

### Slice 3 — memory moments

The patient's **Moments** screen (`/patient/moments`) shows up to twelve of their
own memories one at a time: pinned first, then anything that happened on this date
years ago, then the rest newest-first. Photographs are signed per view; a memory
without a photograph shows its title and story instead of a hole. Nothing moves
until the person presses "Play slowly" (nine seconds a slide), and any control
press stops the timer. On the caregiver's memory page, **In their Moments** offers
three plain choices — in the rotation, pin to the top, keep out — audited as
`memory.moments`. Caregiver-only memories and anything kept out never reach the
screen. The invitation push still waits on the scheduler (§B of `BUILD-STATUS.md`).

### Slice 4 — the family view

`getCareTrends` returns six contiguous weeks of four counts for the caller's own
care space: routines marked done, daily check-ins, check-in chats and memories
added. The caregiver page `/caregiver/trends` draws them as plain bars (no target,
no score) and lists every week with the records behind it, so a number can be
checked rather than trusted. Shared-only check-ins are counted, unshared ones are
not. The existing briefing prompt already refuses medical, diagnostic and
treatment advice, so no wording change was needed there.

### Closing the open list

- **Invitation notification.** An invitation is an event, so it does not need the
  scheduler: the moment one is created, the invitee (when they already have an
  account here) gets a quiet notification through the existing `notifyPerson`
  path, honouring their own preferences and quiet hours. The message carries no
  care-space detail and never the invite token. A new `invitation` kind was added
  to the preference list so it can be switched off.
- **Unified search.** `/caregiver/search` searches memories, reminders, routines
  and people in one box, eight results per group, and each group is returned only
  when the caller may view that resource. A patient's search keeps the same
  `visibility: { $ne: "caregiver" }` guard the memory library uses.
- **People, places and dates.** The memory suggestion now proposes the names the
  text itself uses, a place and a date, alongside tags and a possible routine. A
  place or date is only proposed where the memory has none, so accepting one can
  never overwrite what a caregiver wrote.
- **Localisation.** Navigation, Today (including the day timeline, the check-in
  card and every status message) and Moments now read in English, Hindi and
  Marathi. The remaining patient screens (memories, people, check-in chat,
  companion) and the caregiver screens still need the same pass.

**Still open:** the full Hindi and Marathi sweep, the reminder scheduler, and a
device test for push and the voice session.
