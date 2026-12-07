import test from "node:test";
import assert from "node:assert/strict";
import { patientText } from "../src/lib/patient-copy.js";
test("patient copy follows selected language and preserves names in interpolated text", () => {
  const template = "Hello{{name}}. Would you like to have a short chat?";
  for (const language of ["hi", "mr"]) {
    const translated = patientText(language, template, { name: " Asha" });
    assert.notEqual(translated, "Hello Asha. Would you like to have a short chat?");
    assert.match(translated, /Asha/);
    assert.doesNotMatch(translated, /\{\{/);
  }
  assert.equal(patientText("en", "Good morning"), "Good morning");
  assert.notEqual(patientText("hi", "Good morning"), "Good morning");
});
