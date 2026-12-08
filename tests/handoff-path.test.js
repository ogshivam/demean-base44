import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// app-params.js imports the Base44 SDK through the @/ alias, which plain Node
// cannot resolve, so the rule is checked against the source it is written in.
const source = readFileSync(new URL("../src/lib/app-params.js", import.meta.url), "utf8");

test("only the platform hand-off routes may carry an access token", () => {
  const match = source.match(/const HANDOFF_PATHS = new Set\((\[[^\]]*\])\)/);
  assert.ok(match, "HANDOFF_PATHS must stay a literal Set so this rule is reviewable");
  const paths = JSON.parse(match[1].replace(/"/g, '"'));
  assert.deepEqual(paths.sort(), ["/", "/auth/callback"]);
  for (const path of ["/patient/today", "/caregiver/memories", "/caregiver/dashboard", "/admin"]) {
    assert.ok(!paths.includes(path), `${path} must never accept a session token from the URL`);
  }
});

test("the parameter is stripped before the SDK is asked for a token", () => {
  const strip = source.indexOf("dropUnexpectedAccessToken()");
  const read = source.indexOf("getAccessToken()");
  assert.ok(strip > -1 && read > -1);
  assert.ok(strip < read, "stripping must happen before getAccessToken, or the SDK stores the token first");
});
