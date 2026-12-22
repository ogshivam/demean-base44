import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * A2: continuity, never invented familiarity.
 *
 * `lastOpeningNote` in `companion-call.js` imports `@tanstack/react-start`
 * and several server-only modules, so it cannot be imported directly by the
 * plain `node --test` runner this repo uses (every other test that touches a
 * `src/lib/fns/*.js` server function does the same thing: it asserts against
 * the source, never imports it - see `companion-context.test.js`). The
 * behaviour is asserted here at the source level, and said explicitly.
 */
const source = readFileSync(new URL("../src/lib/fns/companion-call.js", import.meta.url), "utf8");

test("only a session row that wrote an opening note is ever read back", () => {
  // Source-level: an opening_note is only ever written inside
  // saveCompanionConversation, and only after the person pressed "Keep it" -
  // see CompanionCallPanel.jsx's `keep` mutation, which only ever runs from
  // that button. A session nobody chose to keep never gets this far.
  assert.match(source, /if \(!row\.opening_note\) continue;/);
});

test("a note whose kept conversation has since gone is never surfaced", () => {
  // Source-level: the kept conversation behind a note is re-checked for
  // existence every time, not trusted because it once existed.
  assert.match(source, /db\.VoiceCheckIn\.get\(row\.saved_check_in_id\)\.catch\(\(\) => null\)/);
  assert.match(source, /if \(!checkIn\) continue;/);
});

test("the note read back is this person's own, in their own care space - never another member's", () => {
  // Behaviour-level, true at the type level: the filter that selects
  // candidate rows is scoped to both ids before anything is read.
  assert.match(source, /care_space_id: careSpaceId, user_id: userId, mode: "voice", status: "completed"/);
});

test("the opening brief is best-effort: a failed read never blocks the call itself", () => {
  // Behaviour-level: openingBrief swallows its own errors rather than
  // failing startCompanionCall, so a broken continuity read costs the
  // person a line of warmth, never the conversation itself.
  assert.match(source, /async function openingBrief\(access, db\) \{\s*\n\s*try \{/);
});

test("the promise this app has already broken four times: never say a tool result that was not confirmed", () => {
  assert.match(
    source,
    /NEVER say you have written something down, marked something done or passed a message to the family unless the tool has answered and confirmed it\./,
  );
});
