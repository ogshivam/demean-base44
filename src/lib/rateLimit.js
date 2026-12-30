/**
 * Riding out the platform's per-caller read limit.
 *
 * Base44 allows 140 `entity_list` requests per 60 seconds per caller, counted
 * across the whole app. Every server function in this app resolves access
 * before it does anything else, so when a person's budget runs out it is that
 * first read which is refused — which is why `getCompanionVoiceSetup`, a
 * function that makes no list request of its own, was reported as the failure.
 * The person then sees a screen fail for a reason that has nothing to do with
 * the screen.
 *
 * The platform says how long to wait, and it is short ("Retry after 1s"). So a
 * read that is refused waits exactly that long and asks once more. One retry,
 * never a loop: a caller already over budget must not be allowed to spend more
 * than one extra request per read, or the retries become the thing that keeps
 * the limit tripped.
 *
 * No imports, so the rules can be tested on their own.
 */

/** The cap, in milliseconds. Anything longer is better reported than waited out. */
export const MAX_RATE_LIMIT_WAIT_MS = 3000;
const DEFAULT_WAIT_MS = 1000;

/**
 * How long this error asks us to wait, or null when it is not a rate limit.
 *
 * The status is checked first; the message is the fallback, because the
 * platform's own error arrives as `Base44Error: Rate limit exceeded: …` and the
 * SDK does not always set a status on it.
 */
export function rateLimitWaitMs(error) {
  const message = String(error?.message || "");
  const isRateLimit = Number(error?.status) === 429 || /rate limit exceeded/i.test(message);
  if (!isRateLimit) return null;
  const asked = /retry after (\d+(?:\.\d+)?)\s*s/i.exec(message);
  const seconds = asked ? Number(asked[1]) : 0;
  const wait = seconds > 0 ? Math.ceil(seconds * 1000) : DEFAULT_WAIT_MS;
  return Math.min(wait, MAX_RATE_LIMIT_WAIT_MS);
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Runs a read, and runs it once more if the platform refused it for the limit.
 * Anything else — a permission refusal, a missing record, a fault — is rethrown
 * untouched and immediately: those do not become results by being asked twice.
 *
 * `sleep` is injected so the tests do not have to wait a real second.
 */
export async function withRateLimitRetry(run, sleep = pause) {
  try {
    return await run();
  } catch (error) {
    const wait = rateLimitWaitMs(error);
    if (wait === null) throw error;
    await sleep(wait);
    return run();
  }
}
