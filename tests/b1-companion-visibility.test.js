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
  const queries = [...facts.matchAll(/\.Memory\.filter\(([\s\S]*?)\)/g)];
  assert.ok(queries.length >= 1, "the retrieval engine must query memories");
  for (const [, filter] of queries) {
    assert.match(filter, /visibility:\s*\{\s*\$ne:\s*"caregiver"\s*\}/);
  }
});
