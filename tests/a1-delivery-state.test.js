import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The dispatch loop moved out of the route into reminder-dispatch.server.js,
// which claims each occurrence with a token before sending. The rule it has to
// keep is unchanged: a reminder is only marked delivered when the provider
// accepted it, and a refusal is recorded rather than swallowed.
const source = readFileSync(new URL("../src/lib/server/reminder-dispatch.server.js", import.meta.url), "utf8");

test("delivered is only written after the provider accepted", () => {
  const send = source.indexOf("notifyPerson(");
  const mark = source.indexOf("last_delivered_on: now.date");
  assert.ok(send > -1 && mark > -1, "both the send and the mark must exist");
  assert.ok(send < mark, "last_delivered_on must be written after the send, never before");
  assert.match(source, /if \(result\.failed > 0\) throw/, "a failed delivery must not reach the mark");
});

test("every outcome is recorded, including the ones that sent nothing", () => {
  for (const outcome of ["provider_accepted", "no_devices", "suppressed", "failed"]) {
    assert.ok(source.includes(`"${outcome}"`), `${outcome} must be a recorded outcome`);
  }
  assert.match(source, /last_delivery_outcome_on: now\.date/);
});

test("a claim is released when the send fails, so the next run can retry", () => {
  assert.match(source, /catch \{[\s\S]*delivery_claim_on: ""/);
});
