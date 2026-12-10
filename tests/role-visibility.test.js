import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// These four leaks were all the same shape: a read path that checked the care
// space but not the reader's role, in a codebase where every neighbouring path
// checks both. They are asserted against source because the handlers import
// through the @/ alias, and each assertion names the hole it closes.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const insights = read("src/lib/fns/insights.js");
const memories = read("src/lib/fns/memories.js");
const suggestions = read("src/lib/fns/suggestions.js");
const access = read("src/lib/fns/access.js");

test("both caregiver briefings are closed to a patient", () => {
  // A patient holds memories.view and checkins.view, so without a role gate
  // these answered with a model's summary of caregiver-only memories.
  const gates = insights.match(/if \(!canOpenCaregiverDashboard\(access\.role\)\) throw fail\(403/g) || [];
  assert.equal(gates.length, 2, "getCaregiverBriefing and getRoutineAdvice each need the gate");
  assert.match(insights, /import \{ canOpenCaregiverDashboard \} from "@\/lib\/permissions"/);
});

test("'you may have written this already' cannot surface a caregiver-only memory", () => {
  assert.match(memories, /if \(access\.role === "patient"\) similarFilter\.visibility = \{ \$ne: "caregiver" \}/);
});

test("no suggestion about a caregiver-only memory reaches the patient", () => {
  // One guard in the shared helper rather than four at the call sites.
  assert.match(
    suggestions,
    /if \(access\.role === "patient" && memory\.visibility === "caregiver"\) throw fail\(404/,
  );
});

test("an address goes only to the people who run the care space", () => {
  // Blanking for the patient alone left a contributor holding every
  // caregiver's email.
  assert.match(access, /email: canOpenCaregiverDashboard\(access\.role\) \? member\.email \|\| "" : ""/);
  assert.doesNotMatch(access, /email: access\.role === "patient" \? "" :/);
});

test("the rule these four share", () => {
  // Care-space scoping is not visibility scoping. A reader inside the right
  // care space can still be the wrong reader.
  const visible = (role, visibility) => !(role === "patient" && visibility === "caregiver");
  assert.equal(visible("patient", "caregiver"), false);
  assert.equal(visible("patient", "everyone"), true);
  assert.equal(visible("caregiver", "caregiver"), true);
  assert.equal(visible("owner", "caregiver"), true);
});
