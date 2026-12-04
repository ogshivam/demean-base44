# Demean — pilot briefing

This is the operator-facing note for the first small group of real families. It
says plainly what Demean does, what it stores, who can see it, and what it does
not do. Share the relevant parts with pilot families before they start.

**Demean is not a medical device and is not for emergencies.** It does not
diagnose, monitor, or assess anyone's health or memory. It records what a family
chooses to write down and shows it back in a calm, readable way. For anything
urgent, use the phone and emergency services.

---

## What is stored

Everything lives inside one **care space** — one person's space, shared with the
people that person's family chooses.

| Stored | In plain words |
|---|---|
| Care space | Its name and timezone, so "today" means the patient's today |
| Patient profile | Preferred name, full name, birth year, home town, a short "about", a daily note, one photo |
| Members | Each person's name, email, photo, relationship, role and status |
| Memories | Title, the written story, date, era, people, place, tags, cover photo |
| Memory media | Photographs and voice recordings, plus captions and transcripts |
| Reminders | Title, note, time, recurrence, priority, and when it was last delivered or marked done |
| Routines | Name, time, days, and the steps of the routine |
| Priority board | Caregiver-only notes about what needs attention, owner, due date, status |
| Permissions | Which person may view, add, edit or remove which kind of record |
| Consent records | Who agreed to what, in what capacity, and when |
| Invitations | The email invited, what it grants, its expiry and status |
| Activity and audit | A readable feed and an append-only history of who did what |
| AI records | A short job log (type, outcome, error) and cached summaries |
| Push subscriptions | The browser push endpoint of a device that chose to receive reminders |

Media files are stored privately. They are never public links: the app asks the
server for a short-lived signed link each time a photo or recording is opened.

## Who can see it

- **Owner** — the person who created the care space. Full access to everything in
  that space, including permissions, invitations, consent and audit history.
- **Caregiver** — sees and does only what they were granted. A new caregiver starts
  with view-only access to memories and reminders. Nothing is granted by default.
- **Patient** — a deliberately tiny view: today's reminders, memories and people.
  They can mark a reminder done. They cannot reach caregiver screens, the priority
  board, permissions, audit history, or any other care space.
- **Platform administrator** — can manage accounts, but patient content is not
  readable through that role.

A person may belong to more than one care space. What they see is always the
space they currently have open, and the server re-checks that they are still an
active member of it on every request.

## Accessibility on the patient screens

The four patient screens — Today, My memories, My people and Ask about your life —
share one set of reading controls, in the header, on every screen.

- **Text size: Standard, Large, Extra large.** The whole screen scales, not just
  the words: spacing, buttons, cards, dialogs and error messages grow together, so
  nothing overlaps or gets cut off.
- **Higher contrast.** Darker words, stronger borders and a thicker focus ring,
  keeping Demean's warm palette.
- Both settings are **remembered on the device**, so they survive moving between
  screens and closing the browser. They apply only to the patient screens; a
  caregiver's own screens are unchanged.
- **Reduced motion** follows the device setting automatically. Nothing pulses,
  spins or slides; every state is also written in words ("Listening", "Thinking…",
  "That didn't save"), so no information is lost.
- **Keyboard and screen reader.** Every control is a real button or link with a
  written name; the current section is marked for screen readers; loading, saving,
  success and failure are announced once, not repeatedly. Dialogs take focus and
  hand it back when closed.
- **Touch targets** are at least 44–48px, most considerably larger, with space
  between them.
- Marking a reminder done shows "Done" **only after the server confirms it**. If it
  fails, the screen says so plainly and offers the same action again.

## Invitations and permissions

- An invitation is a single-use link tied to **one email address**. It cannot be
  used by another account, reused, or used after it expires.
- Accepting it creates a caregiver membership with exactly the permissions the
  invitation carried.
- Removing a member takes effect on their very next action. Their permissions are
  archived, not deleted, so the history stays readable.
- Changing permissions takes effect immediately. Archived permissions can never
  become active again.
- Owners can see the full permission history on the People & access page.

## AI, plainly

Demean uses AI for a small, fixed set of jobs:

| Job | What is sent | What comes back |
|---|---|---|
| Voice note transcription | The recording | Text the caregiver reviews and edits before saving |
| Writing help for a memory | The details the caregiver typed | A draft the caregiver must accept or discard |
| Tag / reminder suggestions | The memory's own text | Suggestions that need explicit confirmation |
| Today at a glance | Counts and short factual lines computed from stored records | A two-sentence summary and a few things worth a look |
| Worth reviewing | The same kind of computed observations about routines and reminders | Optional suggestions to review |
| Companion answers (patient) | The patient's question and matching memories | An answer that cites the memories it used |

### How it runs, and who pays

- Every AI feature goes through **Base44's built-in integrations** — `InvokeLLM`
  for text and `TranscribeAudio` for recordings. **No vendor API key is stored in
  this app and none is needed**: the platform runs the model and bills it to the
  workspace as integration credits.
- Which model runs is not exposed to the app. Every call is made without naming a
  model, so the platform chooses one, at roughly **1 integration credit per call**.
- All AI calls happen **server-side only**, behind the same care-space permission
  check as the rest of the app.
- Cost control: a care space may run **40 AI jobs in a rolling 24 hours**, and the
  briefing and routine advice are cached, so opening the same view twice costs
  nothing extra.
- The model is given **only** the records listed above, never the whole care
  space, and never anything from another care space.
- The model is instructed never to invent a person, event, date or memory, never
  to draw conclusions about memory or health, and never to give medical advice.
  Every AI answer that matters shows the records it was based on.
- **AI never creates, edits or deletes a record on its own.** Every suggestion
  needs a person to confirm it.
- Archived and inaccessible records are excluded before anything is sent.

### Verified status (checked 4 December 2026)

| Feature | Code path | Status |
|---|---|---|
| Voice-note transcription | `transcribeVoiceNote` → `TranscribeAudio` | **Verified working** — a generated test recording came back word for word |
| Memory writing help | `draftMemoryText` → `InvokeLLM` | **Configured, not runtime-verified** |
| Tag / reminder suggestions | `suggestForMemory` → `InvokeLLM` | **Configured, not runtime-verified** |
| Today at a glance | `getCaregiverBriefing` → `InvokeLLM` | **Configured, not runtime-verified** |
| Worth reviewing | `getRoutineAdvice` → `InvokeLLM` | **Configured, not runtime-verified** |
| Companion answers (patient) | `askCompanion` → `InvokeLLM` | **Configured, not runtime-verified** |

The platform integration itself is verified: a small synthetic `InvokeLLM` call
returned the requested JSON in about two seconds, and a generated sentence was
transcribed back exactly. That proves the integration is live and keyless. It does
**not** prove each feature's own prompt, because none of them were run with real
family content.

### Still unknown

- **Retention and training.** Base44's documentation does not state whether prompts
  or answers are retained or used for model training. Only the Enterprise plan is
  documented as "excluded from AI model training", and this workspace is on
  **Builder**, so no such exclusion is established. Treat AI input as leaving the
  app.
- **Processing region** for AI and transcription calls is not documented.
- The AI usage counter read 0 of 10,000 integration credits for this period at the
  time of the check, which suggests the features had not been run in this billing
  period (the counter may also lag).

## Removing access and data

- A caregiver can be removed by the owner at any time; their access ends at once.
- A person can leave a care space themselves.
- Records are **archived, not erased** — a deliberate safety decision so a family
  cannot lose a memory by accident. Archived records disappear from every screen,
  from the patient view and from AI results, and an owner can restore them.
- Consent can be withdrawn, which is recorded as a new dated entry rather than by
  overwriting the original.
- A full erasure of an account and its care space is a manual request handled by
  the operator. There is no self-serve "delete everything" button yet; ask before
  onboarding anyone who would need one.

## Known limitations (acceptable for a controlled pilot)

1. **Push reminders are not yet automatic.** The five-minute delivery job needs
   the platform scheduler activated. Until then, reminders appear reliably on the
   patient's Today screen whenever the app is open, and the notification setup
   screen can send a test notification.
2. **The saved-on-device copy is a read-only snapshot.** If the connection drops,
   the patient still sees the last Today screen, marked as possibly out of date.
   Nothing queued on the device is sent later.
3. **No native app yet.** Demean runs in the browser; adding it to the home screen
   is the closest thing to an app icon.
4. **One photo or recording at a time** is the practical upload size; very large
   files are compressed on the device before upload.
5. **Dates and times follow the care space's timezone**, not the viewer's. A
   caregiver in another country sees the patient's day.
6. **The AI summary is written English only.**
7. No calendar, social login, connected memory graph or voice check-ins in this
   pilot.
8. **Voice input needs a browser that can listen.** Chrome, Edge and Safari can;
   Firefox cannot, and that screen then says so and invites typing. Recognition
   quality is the browser's, punctuation is often missing, and the browser's own
   speech service does the listening — so the audio goes to that service, while
   Demean keeps no recording.
9. **Text size and contrast are stored on the device, not the account.** A second
   device is set up once more there, and clearing browser data resets them.
10. **Extra large on a small phone** makes each screen longer to scroll. Nothing is
   clipped, but more scrolling is needed.
11. **Screen-reader support was reviewed in code, not on every device.** It has not
   been tested with each screen reader and browser combination; ask a pilot family
   to try theirs before relying on it.

## Before the first family starts

1. Create the care space and fill in the patient's preferred name, home town and a
   daily note — the Today screen is thin without them.
2. Add two or three memories with photos. The patient's first impression is the
   featured memory.
3. Add one reminder for a time you know, then open the patient view and mark it
   done to confirm the round trip.
4. Invite the second caregiver with view-only access, and confirm what they cannot
   see.
5. Connect the patient by their own email, and sit with them for the first open.
