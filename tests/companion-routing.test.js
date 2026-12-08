import test from "node:test";
import assert from "node:assert/strict";
import { FACT_TOPICS, routeQuestion, topicsForQuestion } from "../src/lib/companion-facts.js";

/**
 * The router decides which records a question is answered from. When it places
 * a question wrongly the bundle still comes back full, because a care space
 * almost always has memories - so nothing fails, the model is handed records
 * that cannot answer, and the person is told "I don't know that one" about
 * their own address or their own allergy.
 *
 * This table is the only thing standing between that and a shipped build. Add a
 * row whenever a real question is misrouted; never relax a row.
 */
const CASES = [
  ["What is my address?", "address"],
  ["Where do I live?", "address"],
  ["How do I get home?", "address"],
  ["Which way home?", "address"],
  ["मेरा पता क्या है?", "address"],
  ["माझा पत्ता काय आहे?", "address"],
  ["घर कुठे आहे?", "address"],

  ["Who can I call for help?", "contacts"],
  ["What is my daughter's phone number?", "contacts"],
  ["I need someone to talk to", "contacts"],
  ["मुझे किसे फोन करना चाहिए?", "contacts"],
  ["मदत कोण करेल?", "contacts"],

  ["Am I allergic to anything?", "health"],
  ["What conditions do I have?", "health"],
  ["Who is my doctor?", "health"],
  ["मला कशाची अॅलर्जी आहे?", "health"],
  ["मेरी तबीयत कैसी है?", "health"],

  ["What am I doing today?", "today"],
  ["What is planned?", "today"],
  ["Anything on this afternoon?", "today"],
  ["आज क्या है?", "today"],
  ["आज काय करायचं आहे?", "today"],

  ["Did I take my tablets?", "reminders"],
  ["Have I forgotten anything?", "reminders"],
  ["Did I miss my pills?", "reminders"],
  ["मला काही आठवण करून द्यायची आहे का?", "reminders"],

  ["Tell me about my wedding", "memories"],
  ["Who is Meera?", "memories"],
  ["What did we do in Pune?", "memories"],
  ["मेरी शादी के बारे में बताओ", "memories"],
  ["आमच्या गोष्टी सांग", "memories"],

  ["Who is in my family?", "people"],
  ["Tell me about my son", "people"],
  ["What are my interests?", "people"],
  ["माझं कुटुंब कोण आहे?", "people"],
  ["मेरा परिवार कौन है?", "people"],
];

test("every question reaches the records that can answer it", () => {
  const misrouted = CASES.filter(([question, want]) => !topicsForQuestion(question).includes(want)).map(
    ([question, want]) => `${want} <- ${question}`,
  );
  assert.deepEqual(misrouted, [], "a question that the records can answer was routed elsewhere");
});

test("a plural or an inflection does not defeat a pattern", () => {
  // /\bcondition\b/ never matched "conditions": the trailing boundary fails on
  // the "s". This is the shape of the bug, not one instance of it.
  for (const [question, want] of [
    ["What conditions do I have?", "health"],
    ["What are my addresses?", "address"],
    ["Where are my phone numbers?", "contacts"],
    ["Tell me the stories", "memories"],
    ["What are my plans?", "today"],
  ]) {
    assert.ok(topicsForQuestion(question).includes(want), `${question} should read ${want}`);
  }
});

test("a question nobody can place says so, and still reads something", () => {
  const route = routeQuestion("hm");
  assert.equal(route.matched, false, "an unplaced question must report that it was never placed");
  assert.deepEqual(route.topics, ["memories"], "and still falls back to memories");
});

test("a placed question reports that it was placed", () => {
  const route = routeQuestion("What is my address?");
  assert.equal(route.matched, true);
  assert.ok(route.topics.includes("address"));
});

test("asking about today never reads the reminders twice", () => {
  const topics = topicsForQuestion("Did I take my tablets today?");
  assert.ok(topics.includes("today"));
  assert.ok(!topics.includes("reminders"), "today already carries today's reminders");
});

test("a route only ever names topics we serve", () => {
  for (const [question] of CASES) {
    for (const topic of topicsForQuestion(question)) {
      assert.ok(FACT_TOPICS.includes(topic), `${topic} is not a topic the retrieval serves`);
    }
  }
});
