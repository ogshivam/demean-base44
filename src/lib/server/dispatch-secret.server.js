import { readSecret } from "@/lib/server/secrets.server";

const HEADER = "x-dispatch-secret";
const MAX_FAILURES = 20;
const WINDOW_MS = 5 * 60 * 1000;
const MAX_TRACKED = 500;

// Best effort only: a worker isolate is recycled at any time, so this slows a
// burst of guesses rather than promising a global limit.
const failures = new Map();

const encoder = new TextEncoder();

async function digest(value) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
}

/**
 * Constant time: the two values are reduced to fixed-length digests and compared
 * byte by byte without an early exit, so the comparison reveals nothing about
 * where the supplied value first differs.
 */
function sameBytes(a, b) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) difference |= a[index] ^ b[index];
  return difference === 0;
}

function clientKey(request) {
  return request.headers.get("cf-connecting-ip") || null;
}

export function isThrottled(request) {
  const key = clientKey(request);
  if (!key) return false;
  const entry = failures.get(key);
  if (!entry) return false;
  if (Date.now() - entry.first > WINDOW_MS) {
    failures.delete(key);
    return false;
  }
  return entry.count >= MAX_FAILURES;
}

function noteFailure(request) {
  const key = clientKey(request);
  if (!key) return;
  const now = Date.now();
  const entry = failures.get(key);
  if (!entry || now - entry.first > WINDOW_MS) {
    if (failures.size >= MAX_TRACKED) {
      for (const [trackedKey, tracked] of failures) {
        if (now - tracked.first > WINDOW_MS) failures.delete(trackedKey);
      }
      if (failures.size >= MAX_TRACKED) failures.delete(failures.keys().next().value);
    }
    failures.set(key, { count: 1, first: now });
    return;
  }
  entry.count += 1;
}

/**
 * The dispatch endpoint's only credential. A missing secret, a missing header
 * and a wrong header are refused identically — nothing about the expected value
 * ever leaves this function, and an unconfigured app refuses every caller.
 */
export async function authorizeDispatch(request) {
  if (isThrottled(request)) return { ok: false, status: 429, error: "Too many attempts." };

  const expected = readSecret("DISPATCH_SECRET");
  const supplied = request.headers.get(HEADER) || "";

  const valid =
    expected.length > 0 &&
    supplied.length > 0 &&
    supplied.length <= 512 &&
    sameBytes(await digest(expected), await digest(supplied));

  if (!valid) {
    noteFailure(request);
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  return { ok: true };
}
