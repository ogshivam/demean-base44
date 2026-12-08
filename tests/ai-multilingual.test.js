import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import {
  LANGUAGES,
  answerInLanguage,
  isLanguage,
  languageName,
  normaliseLanguage,
  speechLanguageTag,
  understandAnyLanguage,
} from "../src/lib/languages.js";

test("an unknown language falls back to English rather than breaking", () => {
  for (const bad of [undefined, null, "", "fr", "EN", 7, {}]) {
    assert.equal(normaliseLanguage(bad), "en", `${JSON.stringify(bad)} must fall back`);
    assert.equal(languageName(bad), "English");
    assert.equal(speechLanguageTag(bad), "en-IN");
    assert.ok(!isLanguage(bad));
  }
});

test("each language has a name and a speech tag", () => {
  assert.deepEqual(LANGUAGES, ["en", "hi", "mr"]);
  assert.deepEqual(LANGUAGES.map(languageName), ["English", "Hindi", "Marathi"]);
  assert.deepEqual(LANGUAGES.map(speechLanguageTag), ["en-IN", "hi-IN", "mr-IN"]);
});

test("the prompt line protects names, addresses, numbers and medicines", () => {
  // The safety-critical half. A companion that renders "Ashok Nagar" into
  // another script has produced an address the person cannot read back to a
  // taxi driver, and a transliterated phone number is simply wrong.
  const line = answerInLanguage("mr");
  assert.match(line, /Answer in Marathi/);
  for (const kept of ["addresses", "phone numbers", "medicine names", "times"]) {
    assert.ok(line.includes(kept), `${kept} must be named as untranslatable`);
  }
  assert.match(line, /Never translate or transliterate/);
  assert.match(understandAnyLanguage(), /English, Hindi or Marathi/);
});

// --- the whole AI surface, so a new call cannot ship English-only ---

const root = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "src");
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return /\.jsx?$/.test(entry.name) ? [full] : [];
  });

const files = walk(root).map((file) => ({ file, source: readFileSync(file, "utf8") }));

test("every model call states the language to answer in", () => {
  const offenders = [];
  for (const { file, source } of files) {
    if (!/InvokeLLM\(|createSession\(/.test(source)) continue;
    if (!/answerInLanguage\(/.test(source)) offenders.push(path.relative(process.cwd(), file));
  }
  assert.deepEqual(offenders, [], "these ask a model something without fixing the output language");
});

test("speech recognition is never pinned to one language at a call site", () => {
  const offenders = [];
  for (const { file, source } of files) {
    if (!/useSpeechRecognition\(\{/.test(source)) continue;
    if (file.endsWith("useSpeechRecognition.js")) continue;
    if (!/language: speechLanguageTag\(/.test(source)) offenders.push(path.relative(process.cwd(), file));
  }
  assert.deepEqual(offenders, [], "these dictate in a fixed language whatever the person chose");
});

test("a cached AI answer is keyed by the language it was written in", () => {
  // Without this the first reader's language wins for everyone: the model is
  // never asked again, so no prompt instruction can help.
  const insights = readFileSync(new URL("../src/lib/fns/insights.js", import.meta.url), "utf8");
  assert.match(insights, /const fingerprintFor = \(kind, scopeKey, date, observations, language\)/);
  assert.match(insights, /\$\{date\}\|\$\{language\}/);
  const briefing = readFileSync(new URL("../src/components/insights/BriefingCard.jsx", import.meta.url), "utf8");
  assert.match(briefing, /queryKey: \["briefing", language\]/);
});
