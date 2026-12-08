import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// language.jsx is JSX and imports through the @/ alias, so the rule is checked
// against the source rather than by importing it.
const source = readFileSync(new URL("../src/lib/language.jsx", import.meta.url), "utf8");

test("translate falls back to an empty string, not undefined", () => {
  // today.js returns greeting_key, so a key now arrives from the server. A
  // stale cached response or an older deployed version supplies none, and
  // undefined.replace would white-screen the patient's Today screen.
  assert.match(source, /words\.en\[key\] \|\| key \|\| ""/);
});

test("the behaviour the guard protects", () => {
  const chain = (dictionary, key) => dictionary[key] || key || "";
  assert.equal(chain({ a: "A" }, "a"), "A");
  assert.equal(chain({}, "missing"), "missing");
  assert.equal(chain({}, undefined), "");
  assert.doesNotThrow(() => chain({}, undefined).replace(/x/g, "y"));
});
