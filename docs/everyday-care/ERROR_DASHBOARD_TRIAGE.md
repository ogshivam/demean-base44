# Base44 error dashboard — how to read these entries

The dashboard reports every error a server function throws as "sends back an error instead of
a result", and offers to change the code so it returns a result. For a permission refusal
that offer is wrong: returning a result is exactly what must not happen. Triage each entry
into one of the two classes below before acting on it.

## Class 1 — deliberate refusals. Never "Fix with AI".

| Server function | Message | Guard | Reached by |
|---|---|---|---|
| `listArchived` | Only the owner of this care space can do that. | `requireOwner` | direct URL; the navigation entry is owner-only |
| `getFunctioningActivities` | You do not have permission to do that. | `requireMember(…, "observations", "view")` | direct URL |
| `listFunctioningLogs` | You do not have permission to do that. | same | direct URL |
| `listCareObservations` | You do not have permission to do that. | same | same page as the two above |

These fire when somebody without the grant opens the page by typing its address. The QA plans
instruct the agent to do precisely that (round 2 R9, round 3 E1), so a run of 8 or 9
occurrences from one user normally means the test was carried out. The screen the person sees
is the "not shared with you" panel; that panel appearing is the evidence the refusal worked.

Accepting the dashboard's suggested fix here would return restricted data to someone the
grant refuses. Dismiss these entries instead.

## Class 2 — real request-limit errors

`Rate limit exceeded: entity_list allows 140 requests per 60s for each caller`, seen on
`listResponsibilities`, `listMemories` and `getCompanionVoiceSetup`.

The named function is the victim, not the cause: `getCompanionVoiceSetup` makes no
`entity_list` call of its own and still exceeds the limit. The budget is per caller across the
whole app, and it is spent by the number of server-function calls a person makes, because
every one of them resolves access first.

Cost per call, measured from the code:

| | `entity_list` reads |
|---|---|
| Access resolution, inside every server function | 1 (owner, patient) or 2 (caregiver, which also reads grants) |
| `getToday` | 13 |
| `getCaregiverDashboard` | 14 |
| `getBootstrap` | 5 |
| `listArchived`, `listMemories` | 4 |
| `listResponsibilities` | 3 |
| `getFunctioningActivities`, `listFunctioningLogs` | 1 each |

So one caregiver dashboard load costs about 16 reads and one patient Today about 15. Nine
page loads in a minute reach the limit. Rapid navigation across many screens reaches it
sooner.

### What already changed

PR #6 (`37b65ae`, 26 December) raised default staleness from 30 s to 60 s and the care-space
bootstrap from 30 s to 5 minutes, which removes most repeat reads inside a minute, and made a
refused refresh keep the loaded screen instead of blanking it.

### What changed in response to these entries

A read refused for the limit now waits the delay the platform states — it says
"Retry after 1s" — and is asked once more. One retry, never a loop: a caller already over
budget must not spend more than one extra request per read. See `src/lib/rateLimit.js`.

It is applied to the two reads that every server function makes before it does anything else
(the membership read in `loadAccess`, and the grant read for a caregiver) and to
`entityPages`, the shared paging helper. Those are the reads the limit refuses first, which is
why a function with no list request of its own was reported as the failure. A permission
refusal, a missing record or a fault is rethrown at once and is never retried.

This rides out a brief overshoot. It does not reduce the number of reads a page makes, so it
is not a substitute for the work below.

### Before changing anything else

Read the last-seen time of each rate-limit entry on the dashboard and compare it with
26 December 14:40 IST, when the merge was published.

- Before it: already addressed; measure again rather than patching.
- After it: the change was not enough. The lever then is to stop re-resolving access on every
  call, or to fold a page's several queries into one server function. The precedent is in this
  repository: `getTodayExtras` exists because four functions each re-resolved access and
  tripped this same limit. Do not micro-tune individual list functions.

`/caregiver/care-observations` still fires three server functions, and `/caregiver/settings`
went from two to three when PR #6 added the notification card. Both are candidates for
folding if the timestamps say the problem is current.

### Expected during testing

Round-3 stage D deliberately trips this limit; stage E deliberately trips the class-1
refusals. Entries logged during those stages are the test working, not a fault. The plan asks
the agent to record when it ran them so the entries can be matched.
