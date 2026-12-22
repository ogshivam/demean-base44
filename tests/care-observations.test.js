import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { windowBuckets } from "../src/lib/trend-window.js";
import { describeFunctioning } from "../src/lib/functioning-summary.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const trends = read("src/lib/fns/trends.js");
const careObservations = read("src/lib/fns/care-observations.js");
const erasure = read("src/lib/fns/erasure.js");
const exportBuild = read("src/lib/server/export-build.server.js");
const exportsFn = read("src/lib/fns/exports.js");

// C2: 7 / 30 / 90 days, replacing the fixed eight weeks, each a whole number
// of buckets so nothing falls outside every bucket's range.
test("windowBuckets covers the whole window with no leftover days", () => {
  assert.deepEqual(windowBuckets(7), { bucketDays: 7, bucketCount: 1, totalDays: 7 });
  assert.deepEqual(windowBuckets(30), { bucketDays: 7, bucketCount: 5, totalDays: 35 });
  assert.deepEqual(windowBuckets(90), { bucketDays: 7, bucketCount: 13, totalDays: 91 });
});

test("trends only accepts the three defined windows", () => {
  assert.match(trends, /z\.union\(\[z\.literal\(7\), z\.literal\(30\), z\.literal\(90\)\]\)/);
});

test("trends still carries records behind every bucket's count, and says when some are hidden", () => {
  assert.match(trends, /week\.event_count \+= 1/);
  assert.match(trends, /records_truncated = week\.event_count > week\.records\.length/);
});

// A "30 days" window must fetch 30 days of records, not the 35 days the
// weekly bucket display rounds up to.
test("trends clips the fetched window to exactly the days requested, not the padded bucket total", () => {
  assert.match(trends, /earliest = shift\(today, -\(data\.days - 1\)\)/);
  assert.doesNotMatch(trends, /earliest = shift\(today, -\(totalDays/);
});

// C3/C4: caregiver-reported content must never be reachable by the patient
// role, even though it is gated on the same `checkins` grant the patient has
// view/create on for their own check-ins.
test("every care-observation and functioning handler excludes the patient role", () => {
  const handlerCount = (careObservations.match(/\.handler\(async/g) || []).length;
  const guardCount = (careObservations.match(/= requireCaregiverAccess\(/g) || []).length;
  assert.ok(handlerCount >= 7, "expected several server functions in care-observations.js");
  assert.equal(guardCount, handlerCount, "every handler must call requireCaregiverAccess");
});

test("the patient exclusion is explicit, not inherited from the checkins grant", () => {
  assert.match(careObservations, /access\.role === "patient"/);
});

// C5: evidence-linked, with a date and a count of recorded observations —
// never the days in the window, and never a scored word.
test("describeFunctioning counts only recorded observations, never silent days", () => {
  const activities = [{ id: "a1", name: "Walking" }];
  const logs = [
    { activity_id: "a1", on_date: "2026-01-01", status: "independent" },
    { activity_id: "a1", on_date: "2026-01-02", status: "not_observed" },
    { activity_id: "a1", on_date: "2026-01-03", status: "assistance" },
  ];
  const [result] = describeFunctioning(activities, logs, { from: "2026-01-01", to: "2026-01-03" });
  assert.equal(result.records.length, 2, "the not_observed day must not count as a record");
  assert.match(result.text, /2 observations recorded between 2026-01-01 and 2026-01-03/);
  assert.doesNotMatch(result.text, /declin|wors|improv/i);
});

test("an activity with nothing recorded says so plainly, not as zero progress", () => {
  const [result] = describeFunctioning([{ id: "a2", name: "Cooking" }], [], { from: "2026-01-01", to: "2026-01-03" });
  assert.match(result.text, /no recorded observations between 2026-01-01 and 2026-01-03/);
});

test("no scoring or prediction language appears in the functioning or care-observation modules", () => {
  for (const source of [careObservations]) {
    assert.doesNotMatch(source, /score|predict|risk level|diagnos/i);
  }
});

// C3/C6: new entity kinds must be covered by both export and erasure, and
// erasure.js documents its own history of the opposite bug — counted but
// never wiped, which parks every request at in_progress forever.
test("CareObservation, FunctioningActivity and FunctioningLog are counted and wiped in erasure", () => {
  for (const entity of ["CareObservation", "FunctioningActivity", "FunctioningLog"]) {
    assert.match(erasure, new RegExp(`db\\.${entity}\\.count`), `${entity} must be counted`);
    assert.match(erasure, new RegExp(`wipe\\(db\\.${entity},`), `${entity} must be wiped`);
  }
});

test("account erasure does not delete caregiver-authored observations", () => {
  const accountErasure = erasure.slice(erasure.indexOf("async function eraseAccount"), erasure.indexOf("async function eraseCareSpace"));
  assert.doesNotMatch(accountErasure, /CareObservation|FunctioningActivity|FunctioningLog/);
});

test("the export archive includes caregiver observations and functioning history as their own files", () => {
  assert.match(exportBuild, /care-observations\.csv/);
  assert.match(exportBuild, /functioning-history\.csv/);
  assert.match(exportBuild, /caregiver observations.*cap: 500/);
  assert.match(exportBuild, /daily functioning records.*cap: 2000/);
});

// C6: the consultation report must gate every section on the same
// per-resource permission as the underlying record, and must never reach a
// patient — it is built in part from caregiver-only content.
test("the consultation report checks each section's own permission and excludes the patient", () => {
  assert.match(exportsFn, /access\.role === "patient"/);
  assert.match(exportBuild, /mayCheckins = access\.can\("checkins", "view"\)/);
  assert.match(exportBuild, /mayRoutines = access\.can\("routines", "view"\)/);
  assert.match(exportBuild, /mayReminders = access\.can\("reminders", "view"\)/);
  assert.match(exportBuild, /mayHealth = access\.can\("health", "view"\)/);
});

test("the consultation report's check-ins are the same shared-only query as listCheckIns", () => {
  assert.match(exportBuild, /db\.CheckIn\.filter\(\{ \.\.\.range, shared: true \}/);
});

test("the consultation report never reads VoiceCheckIn", () => {
  assert.doesNotMatch(exportBuild.slice(exportBuild.indexOf("buildConsultationReport")), /VoiceCheckIn/);
});

// A caregiver who holds `export` but not `observations` must not read
// caregiver observations or functioning history through the report after
// being refused them on the direct route. These are the caregiver's own
// record of how a day went, not the patient's check-ins, so they answer to
// their own resource - `observations`, not `checkins`.
test("the consultation report gates caregiver observations and functioning on the observations grant, not just export", () => {
  assert.match(exportBuild, /mayObservations = access\.can\("observations", "view"\)/);
  assert.match(exportBuild, /mayObservations \? db\.CareObservation\.filter\(range/);
  assert.match(exportBuild, /mayObservations \? db\.FunctioningLog\.filter\(range/);
  assert.match(exportBuild, /mayObservations \? db\.FunctioningActivity\.filter\(/);
});
