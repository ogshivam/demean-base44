import test from "node:test";
import assert from "node:assert/strict";
import { reserveAiAttempt } from "../src/lib/server/ai-quota.server.js";

test("AI attempts are scoped to caller and care space, reserved before work, and capped", async () => {
  const calls = [];
  let count = 29;
  const base44 = { asServiceRole: { entities: { AIJob: {
    count: async (query) => { calls.push(["count", query]); return count; },
    create: async (row) => { calls.push(["create", row]); },
  } } } };
  const access = { space: { id: "space" } };
  const user = { id: "user" };
  await reserveAiAttempt(base44, access, user, "memory draft");
  assert.equal(calls[0][1].care_space_id, "space");
  assert.equal(calls[0][1].actor_user_id, "user");
  assert.equal(calls[1][1].job_type, "quota_reservation");
  assert.equal(calls[1][1].input_summary, "memory draft");
  count = 30;
  await assert.rejects(reserveAiAttempt(base44, access, user, "memory draft"), { status: 429 });
  assert.equal(calls.filter(([action]) => action === "create").length, 1);
});
