import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { FACT_TOPICS, contextTopicFrom } from "../src/lib/companion-facts.js";
import { normalizeSpokenReminder } from "../src/lib/reminder-draft.js";

const config = JSON.parse(readFileSync(new URL("../base44/mcp/config.json", import.meta.url), "utf8"));
const profile = config.profiles[0];
const tool = (name) => profile.tools.functions.find((entry) => entry.name === name);

test("the voice profile is the one the app opens calls with", () => {
  assert.equal(profile.id, "7b3c9e41a2d84f60b1c5e9d2");
});

test("companion_context declares a required topic limited to the topics we serve", () => {
  const context = tool("companion_context");
  assert.ok(context, "the context tool is exposed to the voice");
  assert.deepEqual(context.input_schema.required, ["topic"]);
  assert.deepEqual(context.input_schema.properties.topic.enum, FACT_TOPICS);
  assert.equal(context.handler, "/api/companion/context");
  assert.equal(context.method, "get");
});

test("every tool's handler is a route file that exists", () => {
  for (const entry of profile.tools.functions) {
    const file = new URL(`../src/routes${entry.handler}.js`, import.meta.url);
    assert.ok(existsSync(file), `${entry.name} points at ${entry.handler}, which has no route file`);
  }
});

test("the reminder tool is a write with a required title, and no entity is exposed", () => {
  const draft = tool("companion_reminder_draft");
  assert.ok(draft, "the reminder tool is exposed to the voice");
  assert.equal(draft.method, "post");
  assert.deepEqual(draft.input_schema.required, ["title"]);
  assert.equal(draft.annotations.read_only_hint, false);
  for (const [entity, override] of Object.entries(profile.tools.entity_overrides)) {
    assert.deepEqual(override.operations, [], `${entity} must not be reachable through the voice`);
  }
});

test("the context route reads the topic the platform sends, and nothing else", () => {
  const source = readFileSync(new URL("../src/routes/api/companion/context.js", import.meta.url), "utf8");
  assert.match(source, /searchParams\.get\("topic"\)/, "a query parameter is read");
  assert.match(source, /contextTopicFrom/, "the shared topic check is used");
  assert.match(source, /valid_topic_required/);
});

test("one valid topic is required; a missing, empty or unknown topic is refused", () => {
  assert.equal(contextTopicFrom("address"), "address");
  assert.equal(contextTopicFrom("  CONTACTS "), "contacts");
  assert.equal(contextTopicFrom({ topic: "health" }), "health");
  assert.equal(contextTopicFrom(undefined), null);
  assert.equal(contextTopicFrom(null), null);
  assert.equal(contextTopicFrom(""), null);
  assert.equal(contextTopicFrom("   "), null);
  assert.equal(contextTopicFrom("everything"), null);
  assert.equal(contextTopicFrom("address,contacts"), null);
  assert.equal(contextTopicFrom(["address", "contacts"]), null);
  assert.equal(contextTopicFrom({ topic: ["address"] }), null);
  assert.equal(contextTopicFrom({ address: true }), null);
});

const draft = (input) => normalizeSpokenReminder(input);

test("a complete spoken request becomes a draft", () => {
  const result = draft({ title: "Take the tablets", time_of_day: "08:00", recurrence: "daily", said: "remind me" });
  assert.equal(result.ok, true);
  assert.equal(result.draft.title, "Take the tablets");
  assert.equal(result.draft.time_of_day, "08:00");
  assert.equal(result.draft.recurrence, "daily");
  assert.equal(result.draft.date, "");
});

test("an incomplete request asks one question instead of guessing", () => {
  assert.deepEqual(draft({ title: "", time_of_day: "08:00" }), {
    ok: false,
    question: "What should I remind you about?",
    draft: null,
  });
  assert.equal(draft({ title: "Call my daughter" }).question, "What time should I remind you?");
  assert.equal(draft({ title: "Call my daughter", time_of_day: "6pm" }).ok, false);
  assert.equal(draft({ title: "Call my daughter", time_of_day: "25:00" }).ok, false);
  assert.equal(
    draft({ title: "Call my daughter", time_of_day: "18:00", recurrence: "once" }).question,
    "Which day should that be?",
  );
  assert.equal(
    draft({ title: "Garden club", time_of_day: "10:00", recurrence: "weekly" }).question,
    "Which day of the week?",
  );
  assert.equal(
    draft({ title: "Rent", time_of_day: "10:00", recurrence: "monthly" }).question,
    "Which day of the month?",
  );
  assert.equal(
    draft({ title: "Walk", time_of_day: "10:00", recurrence: "custom", date: "2026-12-07" }).question,
    "How often should that repeat?",
  );
});

test("explicit recurrence and corrected details are preserved", () => {
  const weekly = draft({ title: "Garden club", time_of_day: "10:00", recurrence: "weekly", date: "2026-12-07" });
  assert.equal(weekly.draft.weekday, 1, "2026-12-07 is a Monday");

  const once = draft({ title: "Call my daughter", time_of_day: "18:00", date: "2026-12-07", recurrence: "once" });
  assert.equal(once.draft.recurrence, "once", "an explicit one-off remains one-off");

  const corrected = draft({ title: "Call my daughter", time_of_day: "19:30", date: "2026-12-08", recurrence: "once" });
  assert.equal(corrected.draft.time_of_day, "19:30");
  assert.equal(corrected.draft.date, "2026-12-08");
});

test("a title in Hindi or Marathi is kept in the person's own words", () => {
  const hindi = draft({ title: "दवाई लेना", time_of_day: "08:00", recurrence: "daily" });
  assert.equal(hindi.ok, true);
  assert.equal(hindi.draft.title, "दवाई लेना");
  const marathi = draft({ title: "फोन करा", time_of_day: "09:00", date: "2026-12-07", recurrence: "once" });
  assert.equal(marathi.draft.title, "फोन करा");
  assert.equal(marathi.draft.recurrence, "once");
});

test("a draft is never given a time, a day or a repeat the person did not say", () => {
  const unspecifiedRepeat = draft({ title: "Call family", time_of_day: "18:00", date: "2026-12-07" });
  assert.equal(unspecifiedRepeat.ok, false);
  assert.equal(unspecifiedRepeat.question, "Should this be once or repeated?");
  const result = draft({ title: "Take the tablets" });
  assert.equal(result.ok, false);
  assert.equal(result.draft, null);
});