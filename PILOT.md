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

- Processing happens through the Base44 platform's AI integration. No AI vendor
  key is stored in this app.
- The model is given **only** the records listed above, never the whole care
  space, and never anything from another care space.
- The model is instructed never to invent a person, event, date or memory, never
  to draw conclusions about memory or health, and never to give medical advice.
  Every AI answer that matters shows the records it was based on.
- **AI never creates, edits or deletes a record on its own.** Every suggestion
  needs a person to confirm it.
- Summaries are cached until the underlying records change, and a care space is
  limited to 40 AI jobs in a rolling 24 hours so a pilot cannot burn through
  credits unexpectedly.
- Archived and inaccessible records are excluded before anything is sent.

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
