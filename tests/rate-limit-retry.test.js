// The per-caller read limit: how a refused read is ridden out.
// Observed on the Base44 error dashboard as `getCompanionVoiceSetup` failing
// with "Rate limit exceeded: entity_list" despite making no list request of
// its own — the refusal came from the access read every server function makes.
import test from "node:test";
import assert from "node:assert/strict";
import { MAX_RATE_LIMIT_WAIT_MS, rateLimitWaitMs, withRateLimitRetry } from "../src/lib/rateLimit.js";

const limitError = (message, status) =>
  Object.assign(new Error(message), status ? { status } : {});
const PLATFORM = "Rate limit exceeded: entity_list allows 140 requests per 60s for each caller of this app (a signed-in user, a visitor's IP or a service token). Retry after 1s.";

test("the platform's own wording is recognised and its delay is honoured", () => {
  assert.equal(rateLimitWaitMs(limitError(PLATFORM)), 1000);
  assert.equal(rateLimitWaitMs(limitError(PLATFORM.replace("after 1s", "after 3s"))), 3000);
  assert.equal(rateLimitWaitMs(limitError("Rate limit exceeded: entity_list …")), 1000);
  assert.equal(rateLimitWaitMs(limitError("Too many requests", 429)), 1000);
});

test("a long delay is capped rather than waited out", () => {
  assert.equal(rateLimitWaitMs(limitError("Rate limit exceeded. Retry after 60s.")), MAX_RATE_LIMIT_WAIT_MS);
  assert.equal(MAX_RATE_LIMIT_WAIT_MS, 3000);
});

test("nothing else counts as a rate limit", () => {
  for (const error of [
    limitError("You do not have permission to do that.", 403),
    limitError("Only the owner of this care space can do that.", 403),
    limitError("That reminder could not be found.", 404),
    limitError("boom", 500),
    limitError("network"),
    null,
  ]) {
    assert.equal(rateLimitWaitMs(error), null, String(error?.message));
  }
});

test("a refused read waits the stated delay and is asked once more", async () => {
  const waited = [];
  let calls = 0;
  const result = await withRateLimitRetry(
    () => {
      calls += 1;
      if (calls === 1) throw limitError(PLATFORM);
      return Promise.resolve({ items: ["ok"] });
    },
    (ms) => { waited.push(ms); return Promise.resolve(); },
  );
  assert.deepEqual(result, { items: ["ok"] });
  assert.equal(calls, 2);
  assert.deepEqual(waited, [1000]);
});

test("one retry only: a caller over budget never spends more than one extra request", async () => {
  let calls = 0;
  await assert.rejects(
    withRateLimitRetry(
      () => { calls += 1; throw limitError(PLATFORM); },
      () => Promise.resolve(),
    ),
    /Rate limit exceeded/,
  );
  assert.equal(calls, 2);
});

test("a refusal is rethrown at once, never retried and never waited on", async () => {
  let calls = 0;
  let slept = false;
  await assert.rejects(
    withRateLimitRetry(
      () => { calls += 1; throw limitError("You do not have permission to do that.", 403); },
      () => { slept = true; return Promise.resolve(); },
    ),
    /permission/,
  );
  assert.equal(calls, 1);
  assert.equal(slept, false);
});

test("a read that works is not touched", async () => {
  let slept = false;
  const result = await withRateLimitRetry(() => Promise.resolve(42), () => { slept = true; return Promise.resolve(); });
  assert.equal(result, 42);
  assert.equal(slept, false);
});
