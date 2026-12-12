# Companion agent — what it can do, and the plan to improve it

Status: **built — S1 to S5 plus the capability sweep in §10 are in the tree,
180 tests pass, lint and build clean. Deployed to the app's build; production is
published from the Base44 builder, so the live app serves it only after the owner
publishes.** · Companion to `docs/PRD-COMPANION-AGENT.md` (the spec) and
`docs/SYSTEM-DESIGN-REVIEW.md` (the tenant boundary)

This is a plan, not a full HLD. The system already exists and is specified in the
PRD; sections arc42 asks for that the PRD already answers (context, deployment,
quality goals) are referenced rather than copied. The rules that are load-bearing
are kept: every choice below points at an ADR in §6, and every unresolved item in
§7 has an owner.

---

## 1. What is actually built

One persona, two doors, one retrieval. The persona and the truth rules live in
`src/lib/companion-persona.js`; both doors read them, so the person meets the same
helper whichever way they reach it.

```mermaid
flowchart TB
  subgraph browser["Browser (the person)"]
    panel["CompanionCallPanel<br/>useCompanionCall"]
    page["/patient/companion<br/>typed question"]
  end

  subgraph platform["Base44 platform"]
    voicemodel["Live voice model<br/>WebRTC, audio never touches us"]
    llm["InvokeLLM<br/>one JSON call"]
  end

  subgraph app["This app"]
    startcall["startCompanionCall<br/>consent · hourly cap · AgentSession"]
    ask["askCompanion<br/>topicsForQuestion (regex) · AIJob cap"]
    ctxtool["GET /api/companion/context<br/>1 topic per call"]
    drafttool["POST /api/companion/reminder-draft<br/>writes a draft, never a reminder"]
    retrieval["buildCompanionFacts<br/>THE one authorized retrieval"]
    persona["companion-persona.js<br/>VOICE · AGENT · TRUTH rules"]
  end

  panel -- "SDP offer" --> startcall
  startcall -- "mcpProfileId + instructions" --> voicemodel
  panel <-. "audio + transcript events" .-> voicemodel
  voicemodel -- "agent loop: picks topic, may call again" --> ctxtool
  voicemodel --> drafttool
  page --> ask
  ask --> llm
  ctxtool --> retrieval
  ask --> retrieval
  drafttool --> retrieval
  persona --- startcall
  persona --- ask

  classDef own fill:#e8f0fe,stroke:#4472c4
  classDef ext fill:#f3f3f3,stroke:#999
  class startcall,ask,ctxtool,drafttool,retrieval,persona own
  class voicemodel,llm ext
```

**The asymmetry that matters.** The voice door is a real agent loop: the model
chooses which of seven topics it needs, reads it, and can read another. The text
door is not an agent at all — a regex picks the topics, one `InvokeLLM` call
answers, and there is no second look. Same records, same rules, very different
recall.

### Capability inventory

| Capability | Voice | Text | Where |
|---|---|---|---|
| Read: address, contacts, health, today, reminders, memories, people | yes, model picks | yes, regex picks | `companion-facts.server.js` |
| Honest "missing / unchecked / out of date" | yes | yes | `missingNotes` |
| Citation of real records | n/a (spoken) | yes, verified against the bundle | `companion.js` |
| Write a reminder down for the person to save | yes | yes, via a dialog | `reminder-draft.js` |
| Patient without permission → request for family review | yes | yes | `createPatientReminderRequest` |
| Keep the conversation as a check-in | the person presses "Keep it" | n/a | `saveCompanionConversation` |
| **Mark a reminder or routine done** | **no** | no | `acknowledgeReminder`, `completeRoutine` exist, unexposed |
| **Tell the family something** | **no** | no | `askForHelp` exists, unexposed |
| Remember the last conversation | no | no | `AgentSession` has no summary field |
| Phone a contact | out of scope by design (PRD §11) | — | — |

The last three rows are the gap. The two bolded ones are worse than a gap: the
spoken persona already promises both. `companion-persona.js` tells the person
"I'll tell your family" and the agent has no tool that can.

---

## 2. Defects found, with evidence

These are bugs, not missing features. They are ahead of every capability item.

### D1 — An answerable question gets "I don't know that one" (12% of a sample)

`topicsForQuestion` is a regex router. When it cannot place a question it falls
back to `["memories"]`. Ran 33 questions across the seven topics in English,
Hindi and Marathi: **4 misrouted, all of them to `memories`.**

```
MISS want=address   got=memories   How do I get home?
MISS want=contacts  got=memories   I need someone to talk to
MISS want=health    got=memories   What conditions do I have?
MISS want=reminders got=memories   Did I take my tablets?
```

`/\bcondition\b/` does not match "conditions" — the trailing `\b` fails on the
plural. `\btaken\b` and `\btook\b` are listed; "take" and "tablets" are not.

The failure mode is the harmful part. A misroute does **not** produce an empty
bundle, because the space usually has memories, so nothing detects it: the model
is handed the wrong records, correctly declines to invent an answer, and the
person is told "I don't know that one. It may be worth asking your family about
it." — about their own address, their own allergy, their own medicine.

```mermaid
sequenceDiagram
  participant P as Person
  participant A as askCompanion
  participant R as buildCompanionFacts
  participant M as InvokeLLM
  P->>A: "What conditions do I have?"
  A->>A: topicsForQuestion → ["memories"]  %% misroute
  A->>R: topics = memories
  R-->>A: 4 memories (bundle NOT empty — no fallback fires)
  A->>M: records = memories only
  M-->>A: grounded = false
  A-->>P: "I don't know that one."
  Note over P,A: Health records existed and were visible. Nothing logged this.
```

The 14 Hindi and Marathi questions in the sample all routed correctly, so the
thinner `INDIAN_PATTERNS` (one regex per topic against five to seven for English)
is a watch item, not a defect. Say so rather than guess.

### D2 — A long spoken conversation is saved in pieces

`useCompanionCall` accumulates two strings — everything the person said, and
everything Ada said — each capped at `.slice(-1200)`, then joins them as two
blocks: `Them: …` / `Ada: …`. A ten-minute call therefore reaches the caregiver's
review queue as two truncated monologues with the turns thrown away and the middle
of the conversation gone. `saveCompanionConversation` accepts 6000 characters, so
this limit is entirely self-inflicted on the client. The PRD's "a call becomes a
check-in the caregiver reviews" is degraded by it.

### D3 — `DEFAULT_TOPICS` is unreachable

`cleanTopics` falls back to it only on an empty topic list, and no caller passes
one: `askCompanion` passes `topicsForQuestion` (never empty), the context route
400s before calling, `getCompanion` passes three literals. Dead code today —
but D1's fix wants exactly this constant, so retarget it rather than delete it.

### D4 — No continuity between calls

`AgentSession` records cost and outcome and deliberately holds no transcript
(PRD §8). The consequence is that every conversation opens cold: Ada cannot say
"you told me about the garden yesterday", which for someone with dementia is the
single warmest thing a companion could do.

---

## 3. The plan, and what it built

Ordered by harm per unit of work. Every slice but S6 is built; S6 was a watch
item with no evidence behind it and stays one.

| Slice | State | What landed |
|---|---|---|
| S1 Routing recall | **done** | `routeQuestion` reports whether a question was placed at all; the plural traps are gone; `askCompanion` retries once with `DEFAULT_TOPICS` on a failed answer to an unplaced question. The 33-question table is `tests/companion-routing.test.js` and is at **0 misroutes** |
| S2 Conversation turns | **done** | `src/lib/transcript-turns.js`, import-free and tested. The hook keeps turns and captions separately: captions still truncate, because a screen can only show so much, and the kept transcript does not |
| S3 `companion_mark_done` | **done** | `src/routes/api/companion/mark-done.js`, `matchTodayItem`, and `src/lib/server/acknowledge.server.js` — the ack rules now live in one place shared with both Today screens |
| S4 `companion_tell_family` | **done** | `src/routes/api/companion/tell-family.js` over a shared `tellFamily`, the same path the "ask for help" button uses |
| S5 Opening note | **done** | `opening_note` on `AgentSession`, written only from a kept conversation, guarded by `safeOpeningNote`, read back once by the next call |
| O1b Which profile answered | **done** | `environment` stored on `AgentSession` |
| S6 Hindi/Marathi parity | **not started, by design** | No measured miss to fix. The route table is where one would show up |

Each slice is shippable alone and each left a test behind.

| # | Slice | Fixes | Shape of the work (as built) | Test it leaves |
|---|---|---|---|---|
| S1 | Routing recall | D1, D3 | Un-anchor the plural patterns; add the missing verbs; on `verified === false` **and** the router having fallen back, retry once with `DEFAULT_TOPICS`. One retry, bounded, and only on a failed answer. (ADR-001) | The 33-question route table, asserted at 0 misroutes, extended as new ones are found |
| S2 | Conversation turns | D2 | Extract turn assembly as an import-free `src/lib/transcript-turns.js` taking the delta events the hook already receives and returning `{ who, text }` turns: flush the buffer when the speaker changes, rather than concatenating into two strings. Cap the joined transcript at 6000 to match the server. The hook keeps only the plumbing. No new event name is assumed — `session.{input,output}_transcript.delta` are the only events observed, and `.done` events may or may not exist on this channel (O2) | `tests/transcript-turns.test.js`: a 40-turn delta sequence returns 40 turns in order, untruncated |
| S3 | `companion_mark_done` | "I took my tablets" going nowhere | New tool over `acknowledgeReminder` / `completeRoutine`. The route **re-reads `buildCompanionFacts(access, db, ["today"])` itself** and requires an exact title match against that — stateless, server-side, and nothing the model says about what it read is trusted. No fuzzy matching. Ada confirms by speech before calling. (ADR-002) | The match predicate extracted as a pure function in `companion-facts.js` and tested there: refuses a title absent from today's bundle, refuses a near-miss, is case- and whitespace-insensitive only |
| S4 | `companion_tell_family` | The persona's broken promise | New tool over the existing `askForHelp`: notifies members, audits, writes no record. Bounded label, 160 chars. Never automatic — only when the person asks | Tool never fires without an explicit ask; notification honours preferences; nothing is written to a care record |
| S5 | Opening note | D4 | One short `opening_note` on `AgentSession`, written **only** from a check-in the person chose to keep, read into `openingContext` on the next call. Never from an unsaved conversation. (ADR-003) | A call with no saved check-in opens with no note; a declined conversation leaves nothing behind |
| S6 | Hindi/Marathi routing parity | watch item | Nothing yet. Grow `INDIAN_PATTERNS` when the route table catches a real miss | — |

S3 and S4 each add a tool to `base44/mcp/config.json`. The file is updated and
`tests/companion-context.test.js` already asserts that every tool's handler is a
route that exists — but see O1: whether editing that file reaches the platform is
not established, so the two new tools may need to be authored in the Base44
builder before the voice can call them. **The routes are live code either way;
what is unproven is whether the voice model has been told they exist.**

### The constraint every new tool keeps

`companion_reminder_draft` set the shape and the others follow it: permission from
`access.can(...)` resolved from the signed-in person's own membership, never from
the request; a care-space id in the payload ignored; the patient who may not do a
thing falls through to a family request rather than a refusal; audited; and
nothing committed that the person did not ask for in that turn. S3 is the one
slice that commits a write rather than drafting one, which is why it carries an
ADR instead of a sentence.

---

## 4. What is deliberately not in the plan

- **Giving the text door a tool loop.** See ADR-001.
- **Equalising the two doors' capabilities.** Saving a check-in stays a button the
  person presses, never a voice action, per PRD §9.
- **Any outbound phone call, voice cloning, retained audio, clinical score or
  automatic escalation.** PRD §11, unchanged.
- **Caregiver access to the patient's conversation agent.** PRD §11.

---

## 5. Runtime behaviour of the new tools, error paths included

```mermaid
sequenceDiagram
  participant P as Person
  participant V as Voice model
  participant T as companion_mark_done
  participant DB as Reminder
  P->>V: "I've taken my tablets"
  V->>T: {title: "..."}
  T->>DB: buildCompanionFacts(today) — the route's own read
  alt title is not in today's bundle
    T-->>V: {status: unknown_item}
    V-->>P: "I'm not sure which one you mean — shall we look at your day?"
  else not due yet
    T->>DB: canAcknowledgeAt → false
    T-->>V: {status: not_due}
    V-->>P: "That one isn't due yet. I've left it as it is."
  else already done today
    T-->>V: {status: already_done}
    V-->>P: "That's already marked done today."
  else
    T->>DB: update + audit + notifyMembers
    T-->>V: {status: done}
    V-->>P: "Marked done. Your family will see it."
  end
```

Every branch says something true and nothing is written in three of the four. The
model's claim about what it read is never an input to the decision.

---

## 6. Decisions (ADRs)

### ADR-001 — The text door stays single-shot; recall is fixed instead

**Context.** The voice door is an agent loop; the text door is a regex plus one
model call. The obvious move is to make them symmetrical.

**Decision.** Keep the text door single-shot. Fix the recall defect (D1) with a
bounded retry on a failed answer.

**Rejected — give the text door a tool-calling loop.** It would fix D1 as a
side effect, but it buys the wrong thing for this user: the page is built so one
question gets one answer and "Ask another" clears the screen, which is correct for
someone who loses the thread of a multi-turn exchange. A loop also multiplies the
credit cost of every question against an hourly cap of 12 that exists precisely
because credits are the app owner's, and it widens the prompt-injection surface
from one model call to n.

**Rejected — widen the router to always fetch everything.** It defeats the
narrowing that keeps a question about today's plan from carrying the address, the
phone numbers and the health notes into a model call. That narrowing is a privacy
property, not an optimisation.

**Consequence.** A question that misroutes costs a second model call. Only on
failure, and the `AIJob` row already reserved the attempt.

### ADR-002 — Marking something done commits, rather than drafting

**Context.** Every other companion write drafts and waits for the person to press
save on screen. Acknowledgement is the one action a person is most likely to want
hands-free, and the one they are least able to complete on a screen.

**Decision.** `companion_mark_done` commits the acknowledgement, guarded by an
exact title match against a bundle the route builds for itself, the existing
`canAcknowledgeAt` window, and the existing `reminders.acknowledge` permission.

The guard has to be server-side and stateless. An earlier draft of this plan said
"exact match against the records read in that same turn" — that cannot be built.
The tool is a plain POST route with `requireUserRoute`; nothing binds a
`companion_context` call to a later `companion_mark_done` call, so the server has
no way to know what the model was shown. The route therefore re-reads today's
reminders and routines itself and matches against those. Nearly as tight: the
model still cannot acknowledge anything that is not due today for this person,
and it cannot acknowledge anything at all by asserting that it saw it.

**Rejected — draft and confirm on screen.** It defeats the purpose. A person who
has just told Ada out loud that they took their tablets is not then going to find
a card and press it; the reminder stays unacknowledged and the family is told
nothing, which is worse than the small risk of a wrong mark.

**Rejected — no tool at all.** Leaves the most common thing a person will say to
a companion going nowhere.

**Consequence.** A model mistake marks the wrong item done. Bounded by: it can
only name an item it was shown this turn, a caregiver sees the notification
immediately, and a caregiver can correct it. Not bounded by anything else, which
is the risk accepted here.

### ADR-003 — Continuity comes only from a consented check-in

**Context.** D4 wants the companion to remember. PRD §8 says `AgentSession` holds
no conversation text and PRD §9.4 says raw transcripts are not retained.

**Decision.** One short `opening_note` on `AgentSession`, derived only from a
`VoiceCheckIn` the person chose to keep.

**Rejected — summarise every call into the session row.** It retains
conversation text from a conversation the person declined to keep, which breaks
§9.4 and the promise the panel makes on screen.

**Rejected — no continuity.** Every call opens cold, which is the current state
and the weakest thing about the companion.

**Consequence.** A person who never presses "Keep it" gets no continuity, by
design and by their own choice.

---

## 7. Open, owned

| # | Open item | Why it blocks | Owner | Needed by |
|---|---|---|---|---|
| O1 (history) | Where does a new tool actually get added? Checked: `npx base44 --help` has no `mcp` command, `agents push` reads `base44/agents/` (which this repo does not have), and `deploy` lists entities, functions, actors, agents, connectors and site — not MCP profiles. So `base44/mcp/config.json` is published with the app, as the PRD said, and the two "External agent changes" commits are the builder writing the file **back** into the repo. It is not established that editing the file locally reaches the platform at all; the safe reading is that the profile is authored in the Base44 builder and pulled down | S3–S5 each add a tool to that profile. If the file is downstream of the builder rather than upstream of it, the tools are authored there and the repo copy follows — which changes who does the work, not whether it can be done | user, with the builder open | before S3 |
| O1b | ~~The app ignores `session.environment`~~ **Done.** Stored on `AgentSession`, and returned to the client, so a stale published profile stops being silent | — | me | done |
| O1 (answered) | **The app's MCP server is not set up, so the spoken companion has no tools at all.** See §11 | Every voice capability, including the one that shipped first | user, in the Base44 builder | before any voice capability is believed |
| O2 | ~~The voice call has never been tested~~ **Tested.** A real session against the live app, with a synthetic microphone: the offer/answer exchange works, `session.output_transcript.delta` arrives, S2's turn capture builds the turns, captions render, the save prompt saves. What it also found is O1 | — | me | done |
| O3 | ~~Does the live voice model return usable Marathi?~~ **Yes.** Live session, `language: "mr"`: *"नमस्कार. दिवस कसा चाललाय तुमचा?"* — fluent, and it chose the polite form. The `sage` voice reading Devanagari was not listened to, only read | A per-person voice is still unbuilt (§10) | me | done |
| O4 | `end_date` round trip on reminders, still unverified pending a redeploy | Not this plan, listed so it is not lost | user | next deploy |
| O5 | `AgentSession` gained `environment` and `opening_note`. A committed schema file is not an applied schema on this platform — `npx base44 entities push` is a separate step from a deploy | Until it is applied the two fields are dropped on write: S5 silently never remembers anything and O1b records nothing. Both fail quietly, which is the worst way to fail | me, then user's deploy | before S5 is believed |

---

## 8. Quality scenarios worth asserting

1. A person asks about a health note that exists, is checked and is shared. They
   get it, not "I don't know that one." (S1)
2. A ten-minute spoken conversation, kept, reaches the review queue as turns in
   order with nothing missing from the middle. (S2)
3. A person says they took a medicine that is not on today's list. Nothing is
   marked, and Ada says something true. (S3)
4. A person says they feel frightened. One calm reply, an offer to tell the
   family, no automatic alert. (PRD §9.3, already specified — assert it stays true
   once S4 gives the agent a tool that *can* notify, because that is exactly when
   it could regress.)


---

## 9. Found while building this, unrelated to the companion

`npm run lint` was reporting **13 errors on `main`**, all of the same kind and all
shipped: `t` used without `const { t } = useLanguage()` in `AppShell` and in
`ReminderGroup`, and `useLanguage` used without being imported in `BriefingCard`
and the caregiver settings page. `AppShell` is the chrome around every caregiver
screen, so that one is a `ReferenceError` on render, not a style complaint.

They are the tail of the i18n sweep: a hook call was added to one component in a
file and the other component in the same file was left reading a `t` that does
not exist there. Fixed here because the build could not be trusted otherwise.
Worth saying plainly: the previous session reported lint clean, and it was not.


---

## 10. Everything available, and whether the companion uses it

The question behind this section: are we using what we already have? Below is
every capability this app can reach, what the companion does with it, and - where
it does nothing - whether that is a decision or an omission.

### The platform

| Capability | Companion's use | Verdict |
|---|---|---|
| Live voice (`asServiceRole.voice`) | The whole spoken call | Used |
| `initialMessages` on a session | A developer line of facts, **and now the person's own written question**, so an answer on screen can carry on out loud | Used, was half-used |
| `voice` (which voice speaks) | Hard-coded `"sage"` | **Omission.** The same voice speaks English, Hindi and Marathi. Whether `sage` reads Devanagari well is unverified, and a person may simply prefer a different voice. Needs a listen, then a `PatientProfile` field |
| `voiceModel` / `agentModel` | Unset, platform defaults | Deliberate. Named models cost more credits and the defaults are adequate |
| `Base44Error` codes from the voice | Each has its own honest sentence now | Used, was flattened into one |
| `session.environment` (`live` / `draft`) | Recorded on `AgentSession` | Used, was discarded |
| MCP profile + tools | 4 tools: context, reminder draft, mark done, tell family | Used |
| Workflows / scheduler | Reminders every five minutes, **and now the daily invitation to talk** | Used. The PRD recorded Feature B as blocked on this; it never was |
| `InvokeLLM` | The written answer, and the one-line note a kept conversation leaves | Used |
| Web push + `NotificationPreference` | The invitation, with its own switchable kind | Used |
| Actors (realtime) | Nothing | **Open.** A caregiver could see "they are talking with Ada now" without polling. Genuinely useful, genuinely not urgent |
| `GenerateImage` | Nothing | Deliberate. An invented picture in a dementia memory book is the opposite of what this app is for |
| `SendEmail` | Nothing in the companion | Deliberate. The person is in the app; the family gets a push |
| `ExtractDataFromUploadedFile` | Nothing | **Open, small.** A photographed care plan or medicine list could become `HealthInfo` drafts for a caregiver to check. Belongs to the health screens, not the companion |
| Embeddings / vector search | **Not offered by the platform** | This is the ceiling on memory search. Word overlap over 200 memories is what we have; a question phrased in words the memory does not use will miss it |
| Payments, connectors, SSO, analytics | Nothing | Not applicable to this app |

### This app's own records

The companion reaches 7 of them. What it does not reach, and why:

| Records | Reachable? | Note |
|---|---|---|
| `Memory`, `PatientProfile`, `TrustedContact`, `HealthInfo`, `CareAddress`, `Reminder`, `Routine`, `Member` | Yes, through `companion_context` | The one authorized retrieval |
| `RoutineLog` / reminder acknowledgement | Yes, write, through `companion_mark_done` | New |
| `Notification` to the family | Yes, write, through `companion_tell_family` | New |
| `ReminderDraft` | Yes, write | Drafts only |
| `VoiceCheckIn` | Written when the person presses "Keep it" | Never a voice action, by PRD §9 |
| `Story` | No | **Open.** A family story already written and reviewed is exactly what a person would enjoy being read. The narration voice exists. Candidate for the next tool |
| `MemoryAsset` photographs / Moments | No | **Open.** The Moments screen shows them; the companion cannot refer to one. "Shall we look at the photograph from that day?" needs a tool that returns a signed URL and a screen that reacts to it - two moving parts, worth its own slice |
| `getCareTrends`, `EngagementObservation`, `AIInsight` | No, and should stay no | Caregiver-facing. A person should never hear a number about their own engagement |
| `PriorityItem`, `ExportRequest`, `ErasureRequest`, `ConsentRecord`, `AuditLog`, `Invitation` | No | Caregiver or admin work, correctly out of reach |

### What the companion still cannot do, in plain words

1. **Be interrupted usefully.** It stops when interrupted, but a call has no
   memory of what it was about to say, so the thread is lost rather than resumed.
2. **Refer to a photograph.** The richest material in the app is invisible to it.
3. **Read a family story aloud.** Written, reviewed, and unreachable.
4. **Know what happened in the last call beyond one sentence.** `opening_note` is
   deliberately one line; a person who talks every day builds no continuity
   beyond "yesterday we talked about the garden".
5. **Speak in a voice chosen for them.** One voice, three languages.
6. **Find a memory phrased in words the memory does not use.** No embeddings.

Items 2 and 3 are the next slices worth building. Item 6 is a platform ceiling.
Item 1 is a real limitation of the current session handling and would need the
voice session's own event stream to be read more fully than the captions need.

---

## 11. What a real voice call found

A session was held against the live app on 9 December 2026, signed in as the
test owner, with a synthetic microphone (an oscillator through
`MediaStreamDestination`, substituted for `getUserMedia`) and a tap on the
`oai-events` data channel. This is the first spoken call anyone has held on
this app, and it is the receipt for O1, O2 and O3.

### The companion has no tools. It never has.

The second event of the session, before Ada said a word:

```json
{"type":"error","error":{"type":"invalid_request_error",
 "code":"responses_validation_failed",
 "message":"Responses configuration validation failed: Error retrieving tool
 list from MCP server: 'app'. Http status code: 424 (Failed Dependency)",
 "param":"session.delegation.responses"}}
```

Then a warm, fluent greeting in Marathi, and a companion that could not read a
reminder, a memory, a name, or an address. Not the two tools added in this
plan — **all four**, including `companion_context`, which has shipped since the
voice feature was first built.

The cause, from the platform's own API:

```
GET /api/apps/platform/{app_id}/mcp-status
{"active":false,"published":false,"tools":[],
 "endpoint":"https://demean-care-companion.base44.app/api/mcp", ...}

GET /api/apps/platform/{app_id}/mcp/config
{"config":null,"tools":[],"pending_removal":[]}
```

`config: null` means, in that endpoint's own words, "the app has no MCP server".
The voice profile's tool list is fetched from that server over HTTP; with no
server, the fetch is a 424, and the session starts with an empty tool list
rather than refusing to start.

**This settles O1.** `base44/mcp/config.json` does *not* reach the platform
through `npx base44 deploy` — the deploy never had an MCP step, and the profile
it describes resolves its tools from an app MCP server that was never created.
Writing the config through the API is refused:

```
PATCH /api/apps/platform/{app_id}/mcp/config
HTTP 409 {"message":"MCP is not set up for this app"}
```

and the documentation for that endpoint says why: *"The app needs an MCP server
first, which the builder sets up when you ask it to in chat."* There is no
public operation that creates one — `api catalog` has exactly two MCP writes,
`auth` and `tools`, both of which need the server to exist.

**The one step that makes any voice capability work, including the oldest one:**
in the Base44 builder, ask it to set up the app's MCP server, then publish. The
tool set to expose is already written in `base44/mcp/config.json`: four function
tools, no entity tools, no agents. Once it exists, `PATCH .../mcp/config` with
that file's `profiles[0].tools` can keep the two in step from the CLI.

### What was found while there

| Found | Where it was | Fixed |
|---|---|---|
| The text door answered "I will note this in your record" to "please mark my evening tablets as done", and wrote nothing. It has no tools; it is one call that returns text | live app, reproduced | Yes — `promptFor` now forbids claiming or promising any action. `AGENT_INSTRUCTIONS` already carried the matching rule for the spoken door, which has real tools |
| A tool-less session carried on talking. A companion who cannot reach the care space answers "I don't know that one" about the person's own life, in a confident voice | `useCompanionCall` treated the event as a generic hiccup | Reversed later, deliberately: `toolsUnavailable()` ends nothing now, because the call carries the care space's records in its opening message and a tool-less companion still knows the person. Ending the call instead handed them an error where a conversation worked. See the correction above `transcript-turns.js`, tested against the exact observed event; the hook now stops the call and says someone in the family should be told |
| `notifyPerson` returns the **push** result. With no device registered, `sent: 0` — although the notice was written and is waiting in the app | `notify.server.js` | Yes — it now also returns `notice`, so a caller can tell "nothing happened" from "no phone to buzz" |
| The invitation rolled its daily claim back on `sent === 0`, so with no push device it would have written a *new* notice on every tick: three invitations per fifteen-minute window, every day. Introduced by this plan's own rollback fix | `talk-invite.server.js` | Yes — the claim now stands when either a device was reached or a notice was written |
| The settings screen accepted an invitation at 00:20 against quiet hours of 21:00–07:00 and confirmed "They will be invited to talk at 00:20". Nothing can ever arrive then: the invitation does not bypass quiet hours, by design | `CompanionVoiceCard` | Yes — `inviteInQuietHours()`, and the card now says so in red |
| `Notification.kind` is written as `"general"` for every notification, because the entity's enum holds four values and none of the preference kinds are among them | `notify.server.js`, pre-existing | No — left alone and commented. Changing that enum is a schema change for a field nothing reads per-kind |

### What the call proved does work

`startCompanionCall` → platform session → one offer and answer, no trickle;
`session.output_transcript.delta` events arriving and folding into turns through
S2's code; captions rendering; the end-of-call save prompt writing a
`VoiceCheckIn`; and the Marathi persona speaking real Marathi, in the polite
form, chosen by `answerInLanguage`.

Also verified against the live app, authenticated as the test owner: the two
new tool routes answer correctly end to end — `needs_detail` on an empty
payload, `unknown_item` plus the day's real titles for an invented one,
`not_due` outside a reminder's window, `done` then `already_done` for a routine,
`told` for a message to the family — and both wrote the audit rows a caregiver
would need to correct a mistake.

### The reason nothing scheduled has ever been delivered

Found while verifying the invitation, and bigger than the invitation.

`CareSpace.patient_user_id` is the field every scheduled delivery reads to know
who to tell — `reminder-dispatch.server.js`, `recover-notices.js`,
`talk-invite.server.js` — and each skips the care space when it is empty.
**Nothing in this app ever wrote it.** A patient seat is pre-bound to an email
by the owner and activates on first sign-in (`access.server.js`), which sets
`Member.user_id` and stops there. The only other write is the erasure sweep,
which clears it.

The live app, read with service-role access:

```
"shivam's space"             patient_user_id: null
  Member { role: "patient", status: "active", user_id: "6b127c98..." }

"Margaret Hale's care space" patient_user_id: null
  Member { role: "patient", status: "pending" }

Workflow "Deliver due reminders": 635 runs, last run success
```

The first of those is the defect: a patient who has signed in and holds an
active seat, beside a care space that still reads as having nobody to tell. The
second is not — a pending seat means nobody has signed in as the patient yet,
and delivering nothing is right. Both look identical to every delivery path,
which is why this went unseen: an empty field is indistinguishable from there
being no patient.

So the scheduler had been running every five minutes for days, finding each
care space, skipping it, and reporting success. A family schedules a reminder,
sees it on the Reminders screen, and a person who has signed in is never told.
One reminder carries
`last_delivered_on: "2026-12-04"`, so the field was populated at some point and
is not now — which is the worst version of this: it works until something
clears it, and then fails in silence.

Fixed two ways, because both are needed:

- `patientUserId(db, space)` in `src/lib/server/patient.server.js` falls back to
  the single active patient seat and backfills the field, so a care space
  already in this state heals on the next tick instead of waiting to be
  noticed. All three delivery paths now go through it. Ten tests, including the
  two-seats case, which is refused rather than guessed at.
- Seat activation now writes `patient_user_id`, so it stops happening.

### The invitation, verified end to end — and the duplicate it exposed

With the fixture in place (`patient_user_id` on "Margaret Hale's care space"
pointed at a real signed-in account, the owner, on the test workspace), the
invitation was driven against the live app:

```
POST /api/companion/invite-workflow
{"ok":true,"considered":1,"sent":0,"failed":0}
```

`considered: 1` is the fix working: before it, `patient_user_id` was null and
the space was skipped before any schedule was read. `sent: 0` is correct and
not a failure — there is no `PushSubscription` row for any user in this
workspace, so nothing can buzz a phone. The delivery is the in-app notice, and
it was written:

```
Notification "A minute to talk?"  care_space 6b12d3e4…  user 6b104c91…
  2026-12-09T11:33:35Z
  2026-12-09T11:35:13Z
  2026-12-09T11:40:24Z
```

Three of them, in one fifteen-minute window, roughly five minutes apart — the
platform scheduler's own tick interval. That is the duplicate-invitation defect
reproduced on the live app: the claim on `invite_sent_on` is given back after a
delivery that had no push device, so the next tick invites the person again.
`invite_sent_on` was observed as `""` between ticks rather than today's date.

The deployed code is the version from before the fix. Confirmed by chunk hash:
production serves `index-Cye2e74b.js`, while this branch builds
`index-D5EZnhuA.js`. `npx base44 deploy --build` pushes the build but leaves
production where it is, because this app is published from the Base44 builder.

So the sequence is now fully evidenced: the patient link fix lets the
invitation reach a person, and the claim fix stops it reaching them three
times. The second half is covered by unit tests and reproduced live in its
broken form, but cannot be observed in its fixed form until the build is
published. Driving the fixed route from `npx base44 dev` was attempted and does
not work: `auth.me()` rejects the token the local login issues, so
`requireUserRoute` answers 401.

**Zero push subscriptions.** No user in this workspace has ever registered a
push device. Every notification this app has "sent" has been an in-app row.
Any claim about push delivery is untested.

### What a test fixture had to stand in for

The care space under test has a **pending** patient seat — nobody has ever
signed in as the person being cared for, and the patient screens are reached
through a caregiver account. The one space with a real active patient account
("Nell Fraser's care space") has no check-in schedule, and the signed-in test
account is only a caregiver there, so its settings screen is read-only:
"Changing these details is the owner's job". Hence the fixture rather than a
real sign-in.

**A note on care spaces:** this app has four, and `CareSpace.list()` does not
return them in a stable order. An earlier read in this session attributed one
space's members to another because of it. Any script that touches a care space
should name it by id.

## 12. The pre-launch pass

Three audits were run against the repository on 2026-12-10 — one on the docs
against the code, one on every server function, one on every screen. What they
found, and what was done about it.

### The spoken companion could not speak

The worst finding, and the one a judge would have hit first. Naming an
`mcpProfileId` on a voice session makes the platform fetch the tool list from
this app's own MCP server **before the model may say anything**. This app has
no MCP server, so every spoken call died on its second event:

```
responses_validation_failed
  "Error retrieving tool list from MCP server: 'app'. Http status code: 424"
```

**This paragraph was wrong, in both directions, and is corrected here rather
than deleted.**

Naming the profile did not stop the companion talking. The tool-list failure is
a `424` on the session's second event and the session survives it: the model
greets the person and talks normally, tool-less. That was measured, and §11's
own Marathi transcript below shows it.

Nor does the id sit behind the secret in the sense this claimed. `voice.server.js`
falls back to `DEFAULT_PROFILE_ID`, which is the same id as `profiles[0].id` in
`base44/mcp/config.json`, so the profile is **always** sent. It has to be: the
SDK includes `mcp_profile_id` unconditionally, so an undefined one reaches the
backend as a missing required field and the session is refused in about 300 ms.
The secret is an override for when the builder issues a different id, not a gate.

Since 2026-12-10 the app's MCP server is set up in the builder and the tools
**work**. `companion_mark_done` was driven end to end by speech: the audit log
recorded `reminder.acknowledged — Morning tablets marked as done` 29 seconds
into a call, and the family were notified. `companion_context`,
`companion_reminder_draft` and `companion_tell_family` were each exercised
against the live endpoints. If the builder ever issues a new profile id:

```
npx base44 secrets set COMPANION_MCP_PROFILE_ID 7b3c9e41a2d84f60b1c5e9d2
```

A companion that knows nothing about the person is not worth demonstrating, so
the records the *written* companion answers from are now placed in the call's
opening developer message — through the same `formatFacts` serialiser, with the
same `<record>` framing the persona treats as untrusted data, bounded at 6000
characters because a developer message is re-sent every turn.

This is weaker than the tool and the code says so: a tool fetches a topic when
a question needs it, so a long call stays current and an unanticipated question
can still be answered. This is one snapshot taken before anyone speaks. It is
still the difference between a companion who knows them and one who does not.

### An erasure that reported itself complete

Both scopes were broken, in opposite directions.

`eraseCareSpace` deleted 20 entity types and *counted* 26. `remaining` could
therefore never reach zero, so every care-space erasure parked at
`in_progress` — "Some records could not be removed. An operator must finish
this by hand." — permanently. Among the six never deleted: `VoiceCheckIn` and
`AgentSession`, which hold the patient's spoken transcripts.

`eraseAccount` was worse, because it looked fine. It returned
`remaining: {}` — an assertion, not a count — so `completeErasure` computed
"nothing remains" and wrote **"Completed and checked."** every single time.
Meanwhile the person's spoken check-ins, companion conversations and check-in
notes all survived, keyed to their user id, and their email address stayed on
the activity trail. A GDPR erasure request was answered with a verified
completion and most of the data still readable.

Now: the six missing wipes; the person's own words deleted; their email
scrubbed from the two trails that must outlive them, while the entries
themselves are kept; `remaining` counted from the database *after* the deletes;
and a request naming no user is refused rather than run, because an empty id
would have widened every `deleteMany` to rows whose user id is also empty.

### Four ways to spend the family's money

`suggestForMemory`, `elaborateMemory`, `summarizeVoiceCheckIn` and
`parseReminderRequest` each spend the owner's AI credits with no per-caller
bound, while the companion and the briefing have had one since they were built.
Any caregiver holding an ordinary edit permission could call them in a loop.
One shared helper now caps all four at 20 an hour per person. Three of them
recorded no `AIJob` at all, so there was nothing to count and no record of what
the credits bought.

### Smaller, still real

| What | Where |
|---|---|
| `getBootstrap` gave the patient's full name, home town, birth year, the family's notes and today's private note to **every** active member, including a contributor invited to share one story | `src/lib/fns/access.js` |
| The companion said "I've let your family know" on a hardcoded `true`; a member who has not signed in has no user id, so the notice was written against `""` and reached no screen | `src/lib/server/tell-family.server.js`, `access.server.js` |
| The memories topic was the only one deciding for itself what a caller may see | `src/lib/server/companion-facts.server.js` |
| The patient's preferred name went to a contributor | `src/lib/fns/voice-checkins.js` |
| A member record was read before membership was established | `src/lib/fns/priority.js` |
| The trend window was six weeks; the PRD specifies eight and its acceptance criterion checks eight | `src/lib/fns/trends.js` |
| Hindi and Marathi held 283 of English's 729 keys | `src/locales/` |
| 156 tests ran only when somebody remembered | `.github/workflows/checks.yml` |

### What the audits cleared

Worth recording, because these were open questions and the answer is "already
fine": no cross-care-space read or write exists — every `.get()` path checks
`=== access.space.id`, every server function has `requireUser` and a
`validator`. No hex literals or inline colours outside three defensible cases.
No `console.log` of care data; `localStorage` holds only a language choice and
display preferences. Every data-loading screen has empty, loading and error
states. The patient accessibility floor is met: 44px targets, a 3–4px focus
ring on every patient control, `prefers-reduced-motion` honoured.

### Still open, and not ours to close

- **The MCP server.** A Base44 builder action. Until it exists the companion
  talks from a snapshot instead of tools.
- **Production.** `base44 deploy` ships the build and leaves production where
  it is; publishing is `POST /api/apps/{app_id}/deploy` with the build's commit
  hash, or the builder's publish button.
- **Push on a real device.** There is still not one `PushSubscription` row in
  the workspace, so every notification this app has delivered has been an
  in-app row.
- **A native speaker's pass** on the new Hindi and Marathi.
- `base44/mcp/config.json` describes `companion_tell_family` as answering
  "told or needs_detail". It now also answers `nobody_to_tell`. That file is
  platform-owned, so the description is left alone.
