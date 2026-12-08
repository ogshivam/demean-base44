import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { matchTodayItem, todayTitles } from "../src/lib/companion-facts.js";
import { NOTE_LIMIT, safeOpeningNote } from "../src/lib/transcript-turns.js";

const today = {
  reminders: [
    { id: "r1", title: "Blood pressure tablets", time: "08:00", done: false },
    { id: "r2", title: "Water the plants", time: "17:00", done: true },
  ],
  routines: [{ id: "t1", title: "Morning walk", time: "07:00" }],
};

// --- companion_mark_done: what may be marked off ---

test("a title that is on today's list is matched, with its own kind", () => {
  assert.deepEqual(matchTodayItem(today, "Blood pressure tablets"), {
    kind: "reminder",
    id: "r1",
    title: "Blood pressure tablets",
    done: false,
  });
  assert.equal(matchTodayItem(today, "Morning walk").kind, "routine");
});

test("case and spacing do not matter, but nothing else does", () => {
  assert.equal(matchTodayItem(today, "  blood   PRESSURE tablets ").id, "r1");
  assert.equal(matchTodayItem(today, "Morning walk.").id, "t1");
});

test("a near miss is not a match", () => {
  // The cost of a loose match is a family told a medicine was taken when it
  // was not. Fuzzy matching is refused on purpose.
  for (const guess of [
    "the blue tablets",
    "tablets",
    "Blood pressure",
    "Blood pressure tablet",
    "my morning walk",
    "walk",
  ]) {
    assert.equal(matchTodayItem(today, guess), null, `"${guess}" must not settle a real item`);
  }
});

test("nothing can be marked off that is not on this person's day", () => {
  assert.equal(matchTodayItem(today, "Insulin"), null);
  assert.equal(matchTodayItem({}, "Blood pressure tablets"), null);
  assert.equal(matchTodayItem(today, ""), null);
  assert.equal(matchTodayItem(today, undefined), null);
});

test("an item with no id is never matched, however well the title reads", () => {
  // An id only exists on a row this route read for itself. A title with no id
  // behind it is a model's suggestion, not a record.
  assert.equal(matchTodayItem({ reminders: [{ title: "Blood pressure tablets" }] }, "Blood pressure tablets"), null);
});

test("two items with the same title are refused rather than guessed between", () => {
  const twice = { reminders: [{ id: "a", title: "Tablets" }, { id: "b", title: "tablets" }] };
  assert.deepEqual(matchTodayItem(twice, "Tablets"), { ambiguous: true, title: "Tablets" });
});

test("something already marked today is reported as such, not marked again", () => {
  assert.equal(matchTodayItem(today, "Water the plants").done, true);
});

test("the real wording of the day can be read back", () => {
  assert.deepEqual(todayTitles(today), ["Blood pressure tablets", "Water the plants", "Morning walk"]);
  assert.deepEqual(todayTitles({}), []);
});

// --- the note a kept conversation leaves behind ---

test("a note about the day is kept", () => {
  assert.equal(safeOpeningNote("You told me about the garden in Pune."), "You told me about the garden in Pune.");
  assert.equal(safeOpeningNote("  spaced   out  words  "), "spaced out words");
});

test("anything clinical is dropped rather than paraphrased", () => {
  for (const unsafe of [
    "You said you had taken your medicine.",
    "You talked about your tablets.",
    "You seemed confused about the day.",
    "You mentioned your doctor's visit.",
    "You talked about your dementia.",
    "You said you were in pain.",
    "Your risk of falling came up.",
  ]) {
    assert.equal(safeOpeningNote(unsafe), "", `"${unsafe}" must not be stored or read back`);
  }
});

test("the clinical guard holds in Hindi and Marathi, not only in English", () => {
  // The note is written in the language the conversation was in. An
  // English-only guard would let every one of these through and then read it
  // back aloud at the start of the next call.
  for (const unsafe of [
    "तुम्ही तुमच्या औषधाबद्दल बोललात.",
    "आपने अपनी दवा के बारे में बात की.",
    "तुम्ही डॉक्टरांकडे जाण्याबद्दल बोललात.",
    "आपने अस्पताल जाने की बात की.",
    "तुम्हाला दुखणे होते असे सांगितले.",
    "आपने अपनी तबीयत के बारे में बताया.",
    "तुम्ही गोळ्या घेतल्या असे म्हणालात.",
    "तुम्ही गोंधळलेले वाटत होते.",
  ]) {
    assert.equal(safeOpeningNote(unsafe), "", `"${unsafe}" must not be stored or read back`);
  }
});

test("an ordinary Hindi or Marathi note is still kept", () => {
  // The guard drops what is clinical, not everything that is not English.
  assert.equal(
    safeOpeningNote("तुम्ही पुण्यातील बागेबद्दल बोललात."),
    "तुम्ही पुण्यातील बागेबद्दल बोललात.",
  );
  assert.equal(safeOpeningNote("आपने अपनी बेटी की शादी के बारे में बताया."), "आपने अपनी बेटी की शादी के बारे में बताया.");
});

test("a Devanagari sentence end does not defeat a match", () => {
  const day = { routines: [{ id: "t1", title: "सकाळची फेरी" }] };
  assert.equal(matchTodayItem(day, "सकाळची फेरी।")?.id, "t1", "the danda ends the sentence, it is not part of the title");
  assert.equal(matchTodayItem(day, " सकाळची  फेरी ")?.id, "t1");
});

test("an empty, tiny or over-long note is simply not kept", () => {
  assert.equal(safeOpeningNote(""), "");
  assert.equal(safeOpeningNote("hi"), "");
  assert.equal(safeOpeningNote(undefined), "");
  assert.equal(safeOpeningNote(42), "");
  assert.equal(safeOpeningNote("x".repeat(NOTE_LIMIT + 1)), "");
  assert.equal(safeOpeningNote("x".repeat(NOTE_LIMIT)).length, NOTE_LIMIT);
});

// --- the profile the voice actually runs on ---

const config = JSON.parse(readFileSync(new URL("../base44/mcp/config.json", import.meta.url), "utf8"));
const tool = (name) => config.profiles[0].tools.functions.find((entry) => entry.name === name);

test("the companion has exactly the four tools it is meant to have", () => {
  assert.deepEqual(
    config.profiles[0].tools.functions.map((entry) => entry.name),
    ["companion_context", "companion_reminder_draft", "companion_mark_done", "companion_tell_family"],
  );
});

test("marking done takes only a title, and is safe to retry", () => {
  const done = tool("companion_mark_done");
  assert.deepEqual(Object.keys(done.input_schema.properties), ["title"]);
  assert.deepEqual(done.input_schema.required, ["title"]);
  assert.equal(done.method, "post");
  assert.equal(done.annotations.idempotent_hint, true, "the same mark twice must not be a second event");
  assert.equal(done.annotations.destructive_hint, false);
});

test("telling the family carries one bounded message and nothing else", () => {
  const tell = tool("companion_tell_family");
  assert.deepEqual(Object.keys(tell.input_schema.properties), ["message"]);
  assert.deepEqual(tell.input_schema.required, ["message"]);
  assert.equal(tell.method, "post");
});

test("the agent is told never to claim a mark the tool did not confirm", () => {
  const persona = readFileSync(new URL("../src/lib/companion-persona.js", import.meta.url), "utf8");
  assert.match(persona, /Never say something is marked done unless the tool answered/);
  // PRD §9.3: one calm reply and an offer, never an alert sent on their behalf.
  assert.match(persona, /do not call it on your own/);
  assert.match(persona, /never say that you can/);
});
