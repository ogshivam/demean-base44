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

test("every caregiver-facing handler in insights.js is closed to a patient", () => {
  // A patient holds memories.view and checkins.view, so without a role gate
  // these answered with a model's summary of caregiver-only memories.
  //
  // Counting gates was the first version of this test, and it would have
  // stayed green while the app broke: add a third ungated handler and the
  // count of gates is still 2. So each exported handler is checked for its
  // own gate, and a new one arrives untested-but-failing rather than
  // silently covered by someone else's.
  const handlers = [...insights.matchAll(/export const (\w+) = createServerFn/g)].map((m) => m[1]);
  assert.ok(handlers.length >= 2, "expected to find the exported handlers");

  const ungated = handlers.filter((name) => {
    const start = insights.indexOf(`export const ${name} = createServerFn`);
    const next = insights.indexOf("export const ", start + 1);
    const body = insights.slice(start, next === -1 ? insights.length : next);
    return !/canOpenCaregiverDashboard\(access\.role\)/.test(body);
  });
  assert.deepEqual(ungated, [], "these handlers read care-space data with no caregiver gate");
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

// A contributor who also helps care for a second relative was trapped: the
// contributor shell had no space switcher, and "/" routes by role, so every
// way out led back to /contribute.
const contributorShell = read("src/components/contributor/ContributorShell.jsx");
const contributeRoute = read("src/routes/_authed/contribute.jsx");

test("a contributor can reach their other care spaces", () => {
  assert.match(contributorShell, /PatientSpaceSwitcher spaces=\{spaces\}/);
  assert.match(contributeRoute, /spaces=\{data\.spaces \|\| \[\]\}/);
});

test("no care-space switcher prints an untranslated 'for'", () => {
  for (const path of ["src/components/app/SpaceSwitcher.jsx", "src/components/patient/PatientSpaceSwitcher.jsx"]) {
    assert.doesNotMatch(read(path), />for \{/, path);
  }
});
