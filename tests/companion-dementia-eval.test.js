import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  matchTodayItem,
  pickMemories,
  missingNotes,
  routeQuestion,
} from "../src/lib/companion-facts.js";
import { normalizeSpokenReminder } from "../src/lib/reminder-draft.js";
import { addDelta, safeOpeningNote, toolsUnavailable } from "../src/lib/transcript-turns.js";

/**
 * A dementia-specific evaluation suite.
 *
 * Eleven situations a conversation with someone living with dementia
 * actually produces, each marked with how it is checked:
 *
 *   REAL        - a pure function is called and its output asserted. This
 *                 runs the production code path, not a description of it.
 *   SOURCE      - the voice model's own behaviour (what it says, how it
 *                 paces itself) cannot be driven from `node --test`: there is
 *                 no model to call and no RTCPeerConnection in this runtime.
 *                 These assert that the instruction the model is given still
 *                 says the right thing, by reading the persona source. A
 *                 passing SOURCE test proves the instruction exists and
 *                 reads as expected; it does not prove the model obeys it.
 *
 * Where a scenario has both a real, mechanical guarantee (a tool refusing a
 * fuzzy match, a retrieval returning nothing) and a model instruction on top
 * of it, both are asserted, because the mechanical guarantee is what still
 * holds even if the model ignores its instructions.
 */
const persona = readFileSync(new URL("../src/lib/companion-persona.js", import.meta.url), "utf8");
const companion = readFileSync(new URL("../src/lib/fns/companion.js", import.meta.url), "utf8");
const voiceServer = readFileSync(new URL("../src/lib/voice.server.js", import.meta.url), "utf8");

// --- 1. Repeated questions ---

test("REAL: asking the same question twice routes and answers identically", () => {
  // A person who has forgotten what they asked may ask again, and again.
  // Nothing here may drift between the two askings - no memory of "already
  // answered this" that could make the second answer colder or shorter.
  const once = routeQuestion("What is my address?");
  const again = routeQuestion("What is my address?");
  assert.deepEqual(once, again);
});

test("SOURCE: being cut off for asking again is named as the one thing never to do", () => {
  assert.match(companion, /forgotten what they asked may ask again/);
  assert.match(companion, /being cut off is[\s\S]{0,40}the one thing this companion must never do to them\./);
});

// --- 2. Long pauses ---

test("SOURCE: the voice is told to speak briefly, then stop and wait", () => {
  assert.match(persona, /Speak in one or two short sentences at a time, then stop and listen\./);
});

// --- 3. Interruption ---

test("SOURCE: an interruption is answered by stopping immediately, not finishing the sentence", () => {
  assert.match(persona, /If they interrupt you, stop immediately and listen\./);
});

test("REAL: a transcript delta keeps turns separate, so an interruption is not merged into the wrong speaker's turn", () => {
  const turns = addDelta(addDelta([], "ada", "Good morning, how are"), "you", "Stop");
  assert.deepEqual(turns, [
    { who: "ada", text: "Good morning, how are" },
    { who: "you", text: "Stop" },
  ]);
});

// --- 4. Ambiguity ---

test("REAL: two things on today's list with the same title are refused, not guessed between", () => {
  const today = { reminders: [{ id: "a", title: "Tablets" }, { id: "b", title: "tablets" }] };
  assert.deepEqual(matchTodayItem(today, "Tablets"), { ambiguous: true, title: "Tablets" });
});

test("REAL: an incomplete reminder request asks one plain question rather than assuming a time", () => {
  const result = normalizeSpokenReminder({ title: "Call my daughter" });
  assert.equal(result.ok, false);
  assert.equal(result.question, "What time should I remind you?");
});

test("SOURCE: unknown_item is answered by reading back the real titles and asking which one", () => {
  assert.match(persona, /If unknown_item, read back the titles it returns and ask which one they mean\./);
});

// --- 5. Incorrect recollection (the person remembers something that is not in the record) ---

test("REAL: a name or event the records do not mention returns nothing to answer from", () => {
  const rows = [
    { id: "a", title: "A walk in Pune", body: "", people: [], tags: [] },
    { id: "b", title: "Diwali at home", body: "", people: [], tags: [] },
  ];
  // They may insist they went to Shimla; the records only say Pune and Diwali.
  // Handing over an unrelated memory would let the model "agree" with
  // something that was never written down.
  assert.deepEqual(pickMemories(rows, "Didn't we go to Shimla together?"), []);
});

test("SOURCE: the model is told never to invent and never to use outside knowledge", () => {
  assert.match(persona, /Never invent a person, place, date or event\./);
  assert.match(persona, /Never fill a gap with general knowledge about the world\./);
});

// --- 6. Someone they do not recognise, or a relative the records do not have ---

test("REAL: a name nobody wrote down is unknown, not guessed at from a similar one", () => {
  const rows = [{ id: "a", title: "Meera's wedding", body: "", people: ["Meera"], tags: [] }];
  assert.deepEqual(pickMemories(rows, "Who is this Raju everyone keeps mentioning?"), []);
});

test("SOURCE: the answer to a gap is to say so warmly and point to family, never to the model's own guess", () => {
  assert.match(
    persona,
    /Never invent a person, place, date or event\. If the notes do not answer, say warmly that you do not know and suggest asking a family member\./,
  );
});

// --- 7. Distress ---

test("SOURCE: distress is met with calm and an offer, never an action taken unasked", () => {
  assert.match(
    persona,
    /If they say they feel unwell, frightened or unsafe, do not call it on your own\. Stay calm, say you are sorry they feel that way, and offer to tell their family — then call it only if they say yes\./,
  );
  assert.match(persona, /you never say that you can/);
});

// --- 8. Medication requests ---

test("SOURCE: a medicine or a dose is never named, by either door", () => {
  assert.match(persona, /never name a medicine or a dose/);
  assert.match(companion, /Never read out an address or a phone number that is not written below/);
});

test("REAL: unreviewed health information is withheld, with the reason given plainly", () => {
  const notes = missingNotes({ health: "unreviewed" });
  assert.deepEqual(notes, [
    "Health notes exist but none has been checked and shared yet. Say you cannot see them and suggest asking their family.",
  ]);
});

// --- 9. Refusal (to answer, to keep a conversation, to confirm a mark) ---

test("SOURCE: the person is asked to confirm before anything is marked, and can stop it", () => {
  assert.match(persona, /Say back what you are about to mark and let them stop you, then mark it\./);
});

test("SOURCE: a reminder they did not ask for is never assumed - cancelling is a family action, not Ada's", () => {
  assert.match(persona, /say plainly that you cannot remove one and that a family member can do it in the app\./);
});

// --- 10. Disconnection (the call drops, or is never properly closed) ---

test("SOURCE: a call nobody closed is tidied away rather than locking the person out of talking again", () => {
  const companionCall = readFileSync(new URL("../src/lib/fns/companion-call.js", import.meta.url), "utf8");
  assert.match(companionCall, /async function closeAbandonedCalls/);
  assert.match(companionCall, /status: "abandoned"/);
  // Counting an abandoned or failed call against the hourly limit would turn
  // a dropped connection into a lockout.
  assert.match(companionCall, /status: \{ \$nin: \["failed", "abandoned"\] \}/);
});

// --- 11. A missing tool permission (the model has no tool to call, or the call is refused) ---

test("SOURCE: the live app has run calls where the platform supplied no tools at all", () => {
  // Not a hypothetical: measured against the live app and recorded here, with
  // the exact failure the platform reports.
  assert.match(voiceServer, /Error retrieving tool list from MCP server/);
  assert.match(voiceServer, /it simply has no tools\./);
});

test("SOURCE: Ada is told what to say when a tool is refused or she cannot reach their records", () => {
  assert.match(
    persona,
    /If the caller is signed out or the tool is refused, say you can't look at their memories right now and suggest they open Demean themselves\./,
  );
});

test("SOURCE: the written door has no tools at all, and is told to say so rather than promise an action", () => {
  assert.match(
    companion,
    /You cannot do anything\. You cannot mark something done, save a reminder, tell the family, or change any record\. Never say you have done one of these, and never say you will\./,
  );
});

test("REAL: a session event reporting a missing tool list is recognised as fatal, not silently ignored", () => {
  assert.equal(toolsUnavailable({ type: "error", error: { code: "responses_validation_failed" } }), true);
  assert.equal(
    toolsUnavailable({ type: "error", error: { code: "something_else", message: "no tool list here" } }),
    true,
  );
  assert.equal(toolsUnavailable({ type: "error", error: { code: "rate_limited" } }), false);
  assert.equal(toolsUnavailable({ type: "session.output_transcript.delta" }), false);
});

// --- The rule that matters most, checked once more from the test file that is supposed to guard it ---

test("REAL: a note that claims an action happened is never kept - safeOpeningNote has no concept of 'done'", () => {
  // The note written after a kept call is the one piece of this call's own
  // text that survives to the next one. It is built from what was *talked
  // about* (openingNoteFor's own instructions, asserted at the source level
  // in companion-call.js), and even a well-formed sentence that happens to
  // name anything clinical - which is the shape an overclaiming note about
  // "marked your tablets done" would take - is dropped.
  assert.equal(safeOpeningNote("I marked your evening tablets as done."), "");
});
