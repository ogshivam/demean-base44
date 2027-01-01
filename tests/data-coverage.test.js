import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

/**
 * Every entity has to have an answer to two questions: does a care-space
 * erasure delete it, and does an export hand it back? This exists because five
 * entities were found with no answer to either — CareAddress among them, which
 * is where the person lives. A new entity now fails this test until somebody
 * decides, rather than quietly joining the list of things erasure forgets.
 */
const entitiesDir = new URL("../base44/entities/", import.meta.url);
const entities = readdirSync(entitiesDir)
  .filter((name) => name.endsWith(".jsonc"))
  .map((name) => name.replace(/\.jsonc$/, ""));

const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const erasure = read("../src/lib/fns/erasure.js");
const exportBuild = read("../src/lib/server/export-build.server.js");

// Not care-space content: the platform owns these, or they are the erasure and
// export machinery itself.
const NOT_CARE_SPACE_CONTENT = new Set([
  "User",
  "CareSpace",
  "PushConfig",
  "ErasureRequest",
  "ExportRequest",
  // The Care Library. Published writing about dementia, with no care_space_id
  // and nothing about anybody's relative in it, so an erasure has nothing to
  // delete and an export has nothing to hand back. That absence is deliberate:
  // see the note at the top of base44/entities/LibraryArticle.jsonc.
  "LibraryArticle",
  "LibraryPublishedArticle",
  "LibraryRun",
  "LibrarySettings",
]);

// Deliberately outside the archive, each for a stated reason. Erasure still
// covers all of them — this list is only about what a family gets back.
const NOT_EXPORTED = new Map([
  ["AIInsight", "derived from records already in the archive"],
  ["AIJob", "a record of machine work, not the family's content"],
  ["AISuggestion", "derived from records already in the archive"],
  ["AgentSession", "spoken-conversation plumbing; the transcript lives on the session row"],
  ["CalendarEventLink", "ids pointing into a caregiver's own Google Calendar, meaningless outside it"],
  ["CheckInSchedule", "a schedule, not a record of anything that happened"],
  ["EngagementObservation", "derived from check-ins and routines already in the archive"],
  ["Invitation", "links, most of them spent"],
  ["Notification", "delivery records for content already in the archive"],
  ["NotificationPreference", "a per-person setting, not shared content"],
  ["PermissionGrant", "already described by members-and-access.md"],
  ["PushSubscription", "browser tokens, useless anywhere else"],
  ["ReminderDraft", "unfinished drafts; the reminders themselves are exported"],
  ["ReminderRequest", "the patient's own asks, carried on the reminders they became"],
  ["Story", "published stories become memories, which are exported"],
  ["StoryAsset", "published story media becomes memory media, which is exported"],
  ["VoiceCheckIn", "transcripts of the patient's private check-ins, never shared by default"],
]);

test("every care-space entity is deleted by a care-space erasure", () => {
  const missing = entities
    .filter((name) => !NOT_CARE_SPACE_CONTENT.has(name))
    .filter((name) => !erasure.includes(`db.${name}.count(`) || !erasure.includes(`wipe(db.${name},`));
  assert.deepEqual(missing, [], "these entities survive an erasure that reports itself complete");
});

test("every care-space entity is either exported or has a reason not to be", () => {
  const undecided = entities
    .filter((name) => !NOT_CARE_SPACE_CONTENT.has(name))
    .filter((name) => !exportBuild.includes(`db.${name}.filter(`) && !NOT_EXPORTED.has(name));
  assert.deepEqual(undecided, [], "decide whether these belong in a family's copy, then say so here");
});

test("the not-exported list stays honest", () => {
  // An entity that is exported after all must leave this list, or the list
  // stops describing the code.
  const contradictions = [...NOT_EXPORTED.keys()].filter((name) => exportBuild.includes(`db.${name}.filter(`));
  assert.deepEqual(contradictions, [], "these are exported, so they are not exceptions");
  const gone = [...NOT_EXPORTED.keys()].filter((name) => !entities.includes(name));
  assert.deepEqual(gone, [], "these entities no longer exist");
});

test("the person's address and the family's asks reach both paths", () => {
  // The five that were found uncovered, named so a regression is obvious.
  for (const name of ["CareAddress", "Responsibility", "StoryRequest", "ReminderDraft", "CalendarEventLink"]) {
    assert.ok(erasure.includes(`wipe(db.${name},`), `${name} must be erased with the care space`);
  }
  for (const name of ["CareAddress", "Responsibility", "StoryRequest"]) {
    assert.ok(exportBuild.includes(`db.${name}.filter(`), `${name} must be in the family's copy`);
  }
});

// The weekly digest states figures as fact ("14 check-ins"), so a page limit
// there is not a performance choice, it is a wrong number sent to a family.
test("the weekly family update pages instead of guessing", () => {
  const update = read("../src/lib/fns/family-update.js");
  assert.doesNotMatch(update, /limit: \d+/, "a fixed limit here truncates a family's week");
  assert.match(update, /db\.CheckIn\.count\(/, "the check-in figure must be counted, not measured by a page");
  assert.match(update, /entityPages/);
});

// Advertising measurement has no business inside a care space.
test("no advertising tag fires from the patient's own screens", () => {
  const ads = read("../src/lib/google-ads.js");
  assert.doesNotMatch(ads, /trackCallLead/, "calling a relative is not a marketing conversion");
  assert.doesNotMatch(ads, /transaction_id:/, "the signup conversion must not carry a user id");
  const root = read("../src/routes/__root.jsx");
  assert.doesNotMatch(root, /googletagmanager/, "the tag must not load on every page, care screens included");
  for (const file of ["../src/components/patient/HelpContactCard.jsx", "../src/routes/_authed/patient/home-display.jsx"]) {
    assert.doesNotMatch(read(file), /google-ads/, "a patient screen must not import advertising code");
  }
});
