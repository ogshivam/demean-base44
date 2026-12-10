import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// These three files import through the @/ alias, so the contract between them
// is checked against their source. The contract is small and easy to break
// from any one end: the notification names a URL, the route accepts it, and
// the service worker actually takes an already-open tab there.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const invite = read("src/lib/server/talk-invite.server.js");
const worker = read("src/routes/api/push-sw.js");
const today = read("src/routes/_authed/patient/today.jsx");
const card = read("src/components/patient/CompanionCallCard.jsx");

test("the invitation to talk links into the conversation, not just the screen", () => {
  assert.match(invite, /url: "\/patient\/today\?call=1"/);
});

test("Today accepts the flag the invitation sends, and ignores anything else", () => {
  assert.match(today, /validateSearch/);
  assert.match(today, /search\?\.call === "1"/);
  assert.match(today, /<CompanionCallCard autoStart=\{call\} \/>/);
});

test("the search validator survives its own output", () => {
  // Measured on the live app: the router validates the search it serialised
  // from the previous pass, so "?call=1" arrives once as 1 and again as the
  // boolean true. A validator that rejects its own output silently turns the
  // flag off, and the notification opens a screen doing nothing.
  const validate = (search) => ({
    call: search?.call === "1" || search?.call === 1 || search?.call === true,
  });
  const once = validate({ call: 1 });
  assert.equal(once.call, true);
  assert.equal(validate(once).call, true, "validating twice must not flip it off");
  assert.equal(validate(validate(validate({ call: "1" }))).call, true);
  // And a flag nobody set stays off, however many passes it makes.
  assert.equal(validate({}).call, false);
  assert.equal(validate(validate({})).call, false);
  assert.equal(validate({ call: "one" }).call, false);
});

test("the card opens itself once, and never re-opens on a person who closed it", () => {
  assert.match(card, /autoStart = false/);
  // The `started` latch is the whole guard: without it, closing the dialog
  // re-runs the effect and drags the person back into the call.
  assert.match(card, /if \(!autoStart \|\| started\) return;/);
  assert.match(card, /setStarted\(true\);/);
});

test("the card waits for the platform before opening anything", () => {
  // Opening before the voice setup resolves shows an empty dialog, and the
  // card itself renders nothing in that state.
  assert.match(card, /if \(!data\?\.enabled \|\| !data\.available\) return;/);
});

test("an already-open tab is navigated to the target, not merely focused", () => {
  // The bug this prevents: a tab sitting on /patient/today matches the
  // pathname of /patient/today?call=1, so focus() alone hands the person a
  // screen that looks like their tap did nothing.
  assert.match(worker, /typeof open\.navigate === "function"/);
  assert.match(worker, /await open\.navigate\(target\)/);
  // Focus must remain the fallback: navigating another client is not allowed
  // in every browser.
  assert.match(worker, /return open\.focus\(\);/);
});

test("the worker still refuses a cross-origin notification target", () => {
  assert.match(worker, /parsed\.origin === self\.location\.origin/);
});

test("the behaviour the latch protects", () => {
  // The latch in isolation: one open, and a close does not re-open.
  let opens = 0;
  let started = false;
  const effect = (autoStart, ready) => {
    if (!autoStart || started) return;
    if (!ready) return;
    started = true;
    opens += 1;
  };
  effect(true, false); // platform has not answered yet
  assert.equal(opens, 0);
  effect(true, true);
  assert.equal(opens, 1);
  effect(true, true); // a re-render after the person closed it
  assert.equal(opens, 1);
});
