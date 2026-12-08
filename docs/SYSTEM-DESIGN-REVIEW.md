# Demean — system design review

**Written for:** engineers maintaining this app, and whoever next changes an
entity or adds a server function. Assumes you can read the code but have not
held all of it in your head at once.

Date: 2026-12-08. Based on the tree at `540838a`, with every claim below
measured against it rather than recalled.

---

## 1. The invariant the whole app rests on

```
35 of 36 entities:  rls { read: false, create: false, update: false, delete: false }
166 server functions
174 uses of requireUser
168 uses of asServiceRole
```

Row-level security is switched off on every entity but `User`, which has no
`rls` block at all. `asServiceRole` bypasses entity rules entirely. So the
database enforces **nothing** about who may read whose records, and the entire
tenant boundary — one family's memories, medication times, voice recordings and
addresses kept away from another's — lives in application code.

Stated as an invariant:

> Every path that reads or writes a care-space record must resolve the caller's
> membership of that care space on the server, from the caller's identity, and
> must never trust a care space id supplied by the client.

**It currently holds.** Measured: 160 of 166 server functions call
`requireMember`, `requireActiveMember`, `requireOwner` or `requireAdmin`. The
six that do not are:

| Function | Why it is correct |
|---|---|
| `access.js:getBootstrap` | Resolves which spaces the caller belongs to. It cannot require membership of a space it is in the business of discovering. |
| `access.js:createCareSpace` | Creates the first one. There is no membership yet. |
| `access.js:acceptInvitation` | Authorised by the invitation token, not by membership. |
| `access.js:switchCareSpace` | Accepts a requested space only while the caller is an active member; the check is inline rather than through the helper. |
| `access.js:markNotificationRead` | Scoped by `notification.user_id !== context.user.id`. A notification belongs to a person, not a space. |
| `push.js:removePushSubscription` | Scoped by `user_id: context.user.id` in the filter. Same reasoning. |

Two of those are ownership checks rather than membership checks, which is the
right shape for user-owned rows. None is a gap.

### Why this is still the top design risk

The invariant holds *because 160 authors remembered*. There is no mechanism that
makes forgetting fail. A new server function that calls `asServiceRole` and
takes a `care_space_id` from its validator is a cross-tenant read, it compiles,
it passes lint, it passes the test suite, and nothing on screen looks wrong —
the caller simply sees another family's records.

The blast radius is the worst category of data this app holds: a person's
medical reminders, their recorded voice, their home address, and notes their
family wrote believing they were private.

### What to do about it, in order

**First, make forgetting fail — this is cheap and it is the highest-value change
in this document.** Done: `tests/tenant-guard.test.js`, added with this review.
It asserts five things, with the six exemptions above listed by name and
reason:

1. every server function calls `requireUser`;
2. every one reaching `asServiceRole` resolves membership, unless exempted;
3. no validator accepts a `care_space_id`, with `switchCareSpace` the single
   listed exception;
4. that exception is asserted to look the membership up in `Member`, scoped to
   the caller, requiring `status: "active"`;
5. no exemption names a function that no longer exists, so a rename cannot
   leave a stale entry covering some future function.

That converts a silent cross-tenant leak into a red test. The allowlist is the
point: adding to it is a visible decision in a diff.

**Second, do not turn RLS on across the board.** It is tempting and it is the
wrong move here. There is no staging environment — `git push origin main` is a
deploy — and a subtly wrong read rule locks a patient out of their own records
rather than failing loudly. The rules also duplicate logic that already exists
and is tested in application code, so for a while you would have two
authorities that can disagree.

**Third, if you do adopt RLS, adopt it per entity, starting with the ones whose
access rule is simple and whose exposure is worst.** `base44/entities` read
rules accept `$eq/$ne`, `$in/$nin`, `$gt/$gte/$lt/$lte`, `$exists`, `$all`,
`$size`, `$elemMatch`, `$or/$and/$nor`, and template values such as
`{{user.id}}`. Write rules accept a narrower set. Worked examples:

```jsonc
// MemoryAsset — a photograph or a voice recording. Worst exposure, simplest rule.
"rls": {
  "read":   { "care_space_id": { "$in": "{{user.data.care_space_ids}}" } },
  "create": false,   // stays in application code: upload needs the memory's own checks
  "update": false,
  "delete": false
}
```

```jsonc
// Notification — owned by one person, not shared with the space.
"rls": {
  "read":   { "user_id": "{{user.id}}" },
  "update": { "user_id": "{{user.id}}" },   // marking it read is the only write
  "create": false,
  "delete": false
}
```

```jsonc
// AuditLog — append-only, and nobody should be able to edit history.
"rls": {
  "read":   { "care_space_id": { "$in": "{{user.data.care_space_ids}}" } },
  "create": false,
  "update": false,
  "delete": false
}
```

Both care-space rules depend on `user.data.care_space_ids` existing and being
maintained on the `User` record. **It does not exist today.** Introducing it is
the real first step, and it is itself a correctness problem: it duplicates the
`Member` table as denormalised state on the user, so a revoked membership that
fails to update the array leaves a stale grant — exactly the failure RLS was
meant to prevent. Do not start this without deciding who keeps that array
correct and what happens when the two disagree.

Order: a defence-in-depth `read` rule on `MemoryAsset`, `Notification` and
`AuditLog`, keeping every application check in place, and measure for a week
before touching anything else. Leave `create/update/delete` to application code
indefinitely; the write paths carry audit, notification and idempotency
concerns that an entity rule cannot express.

---

## 2. A schema file is not a schema

This cost most of a day and is worth stating plainly, because nothing in the
platform surfaces it.

`base44/entities/Reminder.jsonc` had `end_date` committed, pushed to GitHub,
synced into the sandbox, visible in the builder, and rendering a "Last day"
field on screen. The entity dropped the property on **every** write. The field
existed everywhere except in the database.

Applying a schema is a separate step from shipping the file:

```bash
npx base44 entities push -y    # applies base44/entities/*.jsonc to the data layer
npx base44 deploy --build -y   # rebuilds and deploys the site and functions
```

`base44 deploy` from the builder does the second, not the first. And `entities
push` could not run from this checkout at all until `.app.jsonc` was added — the
CLI answered `App not configured`, and nothing connected that message to the
missing field.

**Consequence for any future entity change:** push the entity, then redeploy,
then verify a round trip through the UI — save a value, reload, read it back.
A worker that booted before the schema changed appears to accept writes and
silently discards the new property.

---

## 3. Caching is part of correctness, not just speed

Two bugs this session were caches, not logic, and both would have survived any
amount of review of the thing that looked broken.

**`getCaregiverBriefing`** keys its stored answer on
`sha256(kind|scope|date|observations)` and `BriefingCard` holds it with
`staleTime: Infinity`. Adding "answer in Marathi" to the prompt changed
nothing, because the model was never asked a second time — the first reader's
language won for everyone. The language is now in both the server fingerprint
and the React Query key.

**The rule:** if a value changes what a cached artefact *contains*, it belongs
in the key. Language, and anything else that shapes generated output, is not a
presentation concern.

Still worth auditing against this rule: `AIInsight` rows, `narrateMemory`'s
audio, and any export built from `describeRecurrence`, which now emits
`", until 2026-12-10"` and is cached in PDF exports.

---

## 4. Where the architecture is genuinely good

Worth recording so it is not refactored away by someone who only reads the risk
sections.

- **`occursOn(reminder, dateISO)` takes the whole record.** Adding `end_date` as
  an inclusive ceiling was one guard in one function and it reached the Today
  screen, the dispatch loop, the caregiver list and the insights — because all
  four call the same function. Had callers destructured fields and passed them
  individually, A13 would have been a ten-file change with four chances to miss
  one.
- **`src/lib/recurrence.js`, `routine-log-pick.js`, `reminder-due.js` and
  `languages.js` have no imports.** They hold the rules that are easiest to get
  wrong and they are directly testable under `node --test` with no alias
  resolution, no React and no platform. Most of the 93 tests exist because of
  this choice. Keep new rule modules import-free.
- **`reminder-dispatch.server.js` claims each occurrence with a token** before
  sending, with a three-minute staleness window, and records an outcome
  (`provider_accepted`, `no_devices`, `suppressed`, `failed`) rather than a
  boolean. On a platform with no transactions and no unique index, this is the
  right shape: converge, record what happened, let the next run finish the job.
- **`reminder-creation.server.js` documents what it does *not* guarantee.** It
  says in its own header that it is best-effort convergence, not exactly-once,
  and names the interleaving that can still deliver twice. That honesty is worth
  more than the code.

---

## 5. Known limits, stated rather than hidden

| Limit | Why it stands |
|---|---|
| No transactions, no unique index | Platform. Every multi-write path converges and self-heals instead; `E1`, `E3`, `E8` were left unfixed for this reason and the reasoning is in `REMEDIATION-PROGRESS.md`. |
| `error-capture.server.js` does not redact platform secrets | Its first line says Base44 replaces the file. `DISPATCH_SECRET` and `VAPID_PRIVATE_JWK` come from `base44:runtime`, not `env`, so the scrubber never sees them. Mitigated by construction: no code puts a secret into an error message. Raise with Base44 rather than patching. |
| Hindi and Marathi cover 282 of 728 keys | Deliberate. `translate()` falls back per key, so caregiver screens render English. Patient screens are asserted complete by test. The remaining 446 need a speaker, not a model — two Marathi wordings in this work were wrong on the first attempt. |
| Reminder delivery is unverified end to end | Needs a scheduler, `DISPATCH_SECRET`, VAPID keys and a real device. The rules are unit-tested; the delivery is not. |
| Role separation is code-derived, not proven | One account holds platform admin, owner and caregiver at once. Cross-role claims need a second account. |
| No staging | `git push origin main` is a deploy. This is the single biggest process risk, and it is why the RLS work above is sequenced as it is. |

---

## 6. If you change one thing

Write the test from section 1 that makes a missing `requireMember` fail. The app
has 99 tests, and the ones that have caught real defects are all the same shape:
sweep the codebase, assert a rule, list the offenders. `tests/ai-multilingual.test.js`,
`tests/query-error-states.test.js` and `tests/locale-coverage.test.js` were each
written after finding the defect by hand, and each now prevents a class of it.

The tenant boundary now has it, in `tests/tenant-guard.test.js`. The next rule
worth the same treatment is section 3: a cache key that omits something which
changes what the cached value contains.
