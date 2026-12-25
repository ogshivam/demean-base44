// Key parity between locales is checked in locale-parity.test.js. This file
// checks the other half: that the code calling t() hands each string the
// values it has slots for. A {name} with no name prints "{name}" to a family.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const root = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "src");
const load = (code) => JSON.parse(readFileSync(path.join(root, "locales", `${code}.json`), "utf8"));
const english = load("en");
const slots = (value) => [...new Set((String(value).match(/\{(\w+)\}/g) || []).map((slot) => slot.slice(1, -1)))].sort();
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const full = path.join(dir, entry.name);
  return entry.isDirectory() ? walk(full) : /\.jsx?$/.test(entry.name) ? [full] : [];
});

/** Every t("key") or t("key", { ... }) with a literal key: [file, key, params | null | "dynamic"]. */
function calls() {
  const found = [];
  for (const file of walk(root)) {
    const text = readFileSync(file, "utf8");
    for (const match of text.matchAll(/(?<![\w.])t\(\s*"([A-Za-z0-9_]+)"\s*(,|\))/g)) {
      let params = null;
      if (match[2] === ",") {
        const rest = text.slice(match.index + match[0].length).trimStart();
        if (!rest.startsWith("{")) params = "dynamic";
        else {
          // Read the object literal to its matching brace, then its top-level keys.
          let depth = 0; let end = 0;
          for (; end < rest.length; end += 1) { if (rest[end] === "{") depth += 1; else if (rest[end] === "}") { depth -= 1; if (depth === 0) break; } }
          const body = rest.slice(1, end);
          let level = 0; let current = ""; const parts = [];
          for (const char of body) {
            if ("({[".includes(char)) level += 1; else if (")}]".includes(char)) level -= 1;
            if (char === "," && level === 0) { parts.push(current); current = ""; } else current += char;
          }
          parts.push(current);
          params = parts.map((part) => part.trim()).filter(Boolean).some((part) => part.startsWith("...")) ? "dynamic" : parts.map((part) => part.trim().split(/[:\s]/)[0]).filter(Boolean).sort();
        }
      }
      found.push([path.relative(root, file), match[1], params]);
    }
  }
  return found;
}
const all = calls();

test("the scan finds the app's translation calls", () => {
  assert.ok(all.length > 1500, `expected well over 1500 t() calls, found ${all.length}`);
  assert.ok(all.filter(([, , params]) => Array.isArray(params)).length > 30, "no calls with values were parsed");
});

test("every key the code asks for exists in English", () => {
  const missing = [...new Set(all.filter(([, key]) => !Object.hasOwn(english, key)).map(([file, key]) => `${key} (${file})`))];
  assert.deepEqual(missing, []);
});

test("a string with {slots} is always given a value for each of them", () => {
  const wrong = [];
  for (const [file, key, params] of all) {
    const need = slots(english[key] ?? "");
    if (!need.length || params === "dynamic") continue;
    const given = params || [];
    const absent = need.filter((slot) => !given.includes(slot));
    if (absent.length) wrong.push(`${file}: t("${key}") is not given {${absent.join("}, {")}}`);
  }
  assert.deepEqual(wrong, []);
});

test("no call passes a value its string has no slot for", () => {
  // Harmless on screen, but it means the sentence and the code disagree about
  // what is being said - usually a slot renamed in one and not the other.
  const wrong = [];
  for (const [file, key, params] of all) {
    if (!Array.isArray(params) || !Object.hasOwn(english, key)) continue;
    const need = slots(english[key]);
    const extra = params.filter((name) => !need.includes(name));
    if (extra.length) wrong.push(`${file}: t("${key}") passes ${extra.join(", ")} but the string has ${need.length ? `{${need.join("}, {")}}` : "no slots"}`);
  }
  assert.deepEqual(wrong, []);
});

test("a count is never glued to a hard-coded English plural", () => {
  // `${count} ${t("day")}s` reads "3 दिनs" in Hindi.
  const wrong = [];
  for (const file of walk(root)) {
    const text = readFileSync(file, "utf8");
    for (const match of text.matchAll(/\{t\("[A-Za-z0-9_]+"(?:,[^)]*)?\)\}s\b|t\("[A-Za-z0-9_]+"\)\s*\+\s*"s"|\$\{t\("[A-Za-z0-9_]+"\)\}s\b/g)) wrong.push(`${path.relative(root, file)}: ${match[0]}`);
  }
  assert.deepEqual(wrong, []);
});

test("every slot survives into Hindi and Marathi with the same name", () => {
  for (const code of ["hi", "mr"]) {
    const dictionary = load(code);
    const wrong = Object.keys(english).filter((key) => Object.hasOwn(dictionary, key) && slots(dictionary[key]).join() !== slots(english[key]).join());
    assert.deepEqual(wrong, [], `${code}.json`);
  }
});
