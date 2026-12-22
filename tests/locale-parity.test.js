import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const DIR = new URL("../src/locales/", import.meta.url);
const files = readdirSync(DIR).filter((name) => name.endsWith(".json")).sort();
const load = (name) => JSON.parse(readFileSync(new URL(name, DIR), "utf8"));

// A workstream that must not touch src/locales/*.json still needs to call
// t("newKey"): it parks the English text in docs/pending-keys-<name>.json
// instead, for a later pass to fold into every locale in one place. Those
// keys are accounted for, just not yet merged into en/hi/mr.
const docsRoot = new URL("../docs/", import.meta.url);
const pendingKeys = new Set(
  readdirSync(docsRoot)
    .filter((name) => /^pending-keys-.*\.json$/.test(name))
    .flatMap((name) => Object.keys(JSON.parse(readFileSync(new URL(name, docsRoot), "utf8")))),
);

const PLACEHOLDER = /\{(\w+)\}/g;
const placeholders = (value) => new Set(String(value).match(PLACEHOLDER) || []);

test("every locale file is present", () => {
  assert.deepEqual(files, ["en.json", "hi.json", "mr.json"]);
});

test("no locale holds a key English does not", () => {
  // The direction that matters. A key in hi.json with no counterpart in
  // en.json is a typo or a leftover: nothing reads it, and translate() would
  // never reach it. The opposite direction is not an error - translate()
  // falls back to English per key, so a caregiver screen that is only in
  // English renders in English rather than breaking.
  const english = Object.keys(load("en.json"));
  for (const name of files.filter((file) => file !== "en.json")) {
    const extra = Object.keys(load(name)).filter((key) => !english.includes(key));
    assert.deepEqual(extra, [], `${name} holds keys that do not exist in English`);
  }
});

test("the patient's own screens are fully translated", () => {
  // Where full coverage is not negotiable. A person living with dementia
  // cannot work around a language they do not read, and these are the screens
  // they use alone. Caregiver screens may lag; these may not.
  const patientKeys = new Set();
  const read = (file) => readFileSync(new URL(`../${file}`, DIR), "utf8");
  const walk = (dir) =>
    readdirSync(new URL(`../${dir}`, DIR), { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? walk(`${dir}/${entry.name}`) : entry.name.endsWith(".jsx") ? [`${dir}/${entry.name}`] : []);
  for (const file of [...walk("routes/_authed/patient"), ...walk("components/patient")]) {
    for (const [, key] of read(file).matchAll(/\bt\(\s*"([A-Za-z0-9_]+)"/g)) patientKeys.add(key);
  }
  assert.ok(patientKeys.size > 40, `expected the patient screens' keys, found ${patientKeys.size}`);
  for (const name of files.filter((file) => file !== "en.json")) {
    const dictionary = load(name);
    const missing = [...patientKeys].filter((key) => !Object.hasOwn(dictionary, key) && !pendingKeys.has(key)).sort();
    assert.deepEqual(missing, [], `${name} is missing patient-facing keys`);
  }
});

test("translation coverage is reported, not asserted", () => {
  // A number rather than a gate, so the caregiver screens can be translated a
  // few at a time without the suite turning red, and so the figure is visible
  // when somebody asks how far along it is.
  const total = Object.keys(load("en.json")).length;
  for (const name of files.filter((file) => file !== "en.json")) {
    const done = Object.keys(load(name)).length;
    console.log(`    ${name}: ${done}/${total} keys (${Math.round((done / total) * 100)}%)`);
    assert.ok(done > 0, `${name} must hold something`);
  }
});

test("no locale value is blank", () => {
  for (const name of files) {
    for (const [key, value] of Object.entries(load(name))) {
      assert.equal(typeof value, "string", `${name} ${key} is not a string`);
      assert.ok(value.trim().length > 0, `${name} ${key} is blank`);
    }
  }
});

test("a translated string keeps the placeholders English declares", () => {
  const english = load("en.json");
  for (const name of files.filter((file) => file !== "en.json")) {
    const dictionary = load(name);
    for (const [key, value] of Object.entries(english)) {
      assert.deepEqual(
        [...placeholders(dictionary[key])].sort(),
        [...placeholders(value)].sort(),
        `${name} ${key} does not carry the same {placeholders} as English`,
      );
    }
  }
});

test("two different English strings never translate to the same words", () => {
  // Found live: the Marathi nav rendered Reminders and Memories as the same
  // word, so a caregiver could not tell the two sections apart. Keys that
  // share their English are allowed to share a translation; keys that do not
  // must stay distinguishable.
  const english = load("en.json");
  for (const name of files.filter((file) => file !== "en.json")) {
    const dictionary = load(name);
    const byTranslation = new Map();
    for (const [key, value] of Object.entries(dictionary)) {
      const existing = byTranslation.get(value);
      if (existing && english[existing] !== english[key]) {
        assert.fail(
          `${name}: "${value}" is used for both ${existing} ("${english[existing]}") ` +
            `and ${key} ("${english[key]}") - the two become indistinguishable on screen`,
        );
      }
      if (!existing) byTranslation.set(value, key);
    }
  }
});

test("no two keys hold the same English", () => {
  // A duplicate key is a translation that has to be maintained twice and
  // drifts. Both halves of a merge adding their own key for one phrase is how
  // they appear.
  const seen = new Map();
  for (const [key, value] of Object.entries(load("en.json"))) {
    const existing = seen.get(value);
    assert.ok(!existing, `${key} and ${existing} both mean "${value}" - keep one`);
    seen.set(value, key);
  }
});

test("Hindi does not borrow Marathi words, and Marathi does not borrow Hindi ones", () => {
  // Found on the live app: the patient's own "save my memory" button read
  // "मेरी आठवण सहेजिए" in Hindi. आठवण is the Marathi word for a memory; Hindi
  // is याद. Both are feminine, so the sentence around it read correctly and
  // nothing flagged it - a Hindi speaker simply met a Marathi noun on the
  // screen where they write about their own life.
  //
  // Whole words only. A substring check fails here: याद is Hindi for a memory,
  // but यादी is ordinary Marathi for a list, and "याद" sits inside it. These
  // two languages share most of their vocabulary, so the lists stay short and
  // hold only words that are plainly wrong in the other language.
  const marathiOnly = ["आठवण", "आठवणी", "आहे", "नाही", "तुमच्या", "माझ्या", "त्यांना"];
  const hindiOnly = ["याद", "यादें", "नहीं", "आपके", "मेरे", "उन्हें"];

  // Devanagari has no \\b in JavaScript regexes, so tokenise on everything that
  // is not a Devanagari letter or vowel sign.
  const words = (value) => String(value).split(/[^\u0900-\u097F]+/).filter(Boolean);

  const offenders = (dictionary, banned, label) =>
    Object.entries(dictionary)
      .filter(([, value]) => words(value).some((word) => banned.includes(word)))
      .map(([key, value]) => `${label} ${key}: ${String(value).slice(0, 48)}`);

  assert.deepEqual(offenders(load("hi.json"), marathiOnly, "hi"), [], "Marathi words in the Hindi file");
  assert.deepEqual(offenders(load("mr.json"), hindiOnly, "mr"), [], "Hindi words in the Marathi file");
});
