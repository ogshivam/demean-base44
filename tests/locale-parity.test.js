import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const DIR = new URL("../src/locales/", import.meta.url);
const files = readdirSync(DIR).filter((name) => name.endsWith(".json")).sort();
const load = (name) => JSON.parse(readFileSync(new URL(name, DIR), "utf8"));

const PLACEHOLDER = /\{(\w+)\}/g;
const placeholders = (value) => new Set(String(value).match(PLACEHOLDER) || []);

test("every locale file is present", () => {
  assert.deepEqual(files, ["en.json", "hi.json", "mr.json"]);
});

test("every locale has exactly the keys English has", () => {
  const english = Object.keys(load("en.json")).sort();
  for (const name of files) {
    const keys = Object.keys(load(name)).sort();
    const missing = english.filter((key) => !keys.includes(key));
    const extra = keys.filter((key) => !english.includes(key));
    assert.deepEqual({ missing, extra }, { missing: [], extra: [] }, `${name} differs from en.json`);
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
