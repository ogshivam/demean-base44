import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("both Companion memory queries exclude caregiver-only records", () => {
  const source = readFileSync(new URL("../src/lib/fns/companion.js", import.meta.url), "utf8");
  const queries = [...source.matchAll(/\.Memory\.filter\(([\s\S]*?)\{\s*sort:/g)];
  assert.equal(queries.length, 2);
  for (const [, filter] of queries) assert.match(filter, /visibility:\s*\{\s*\$ne:\s*"caregiver"\s*\}/);
});
