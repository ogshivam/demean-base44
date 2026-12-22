import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("the patient is never offered a caregiver-only memory to ask about", () => {
  // getCompanion builds the suggested questions. A caregiver may legitimately
  // see their own notes here, so the exclusion is scoped to the patient rather
  // than applied to everyone.
  const source = read("../src/lib/fns/companion.js");
  const queries = [...source.matchAll(/\.Memory\.filter\(([\s\S]*?)\{\s*sort:/g)];
  assert.equal(queries.length, 1, "getCompanion should hold the only direct Memory query left");
  assert.match(queries[0][1], /access\.role === "patient" \? \{ visibility: \{ \$ne: "caregiver" \} \}/);
});

test("the grounding retrieval excludes caregiver-only memories for everyone", () => {
  // Answers are generated from this bundle and read aloud, so the exclusion
  // here is unconditional: a caregiver's private note must never be spoken
  // back into the room.
  const facts = read("../src/lib/server/companion-facts.server.js");
  // The read now goes through `retrieveMemories(db.Memory, query, …)`, which
  // ranks against the whole book instead of the newest page. The query object
  // it is handed is still the thing that has to carry the exclusion, and the
  // module itself adds no visibility rules of its own.
  const queries = [...facts.matchAll(/(?:\.Memory\.filter|retrieveMemories)\(([\s\S]*?)\)/g)];
  assert.ok(queries.length >= 1, "the retrieval engine must query memories");
  for (const [, filter] of queries) {
    assert.match(filter, /visibility:\s*\{\s*\$ne:\s*"caregiver"\s*\}/);
  }
  const retrieval = read("../src/lib/memory-retrieval.js");
  assert.doesNotMatch(retrieval, /visibility:/, "visibility filtering belongs to the caller, in one place");
});
