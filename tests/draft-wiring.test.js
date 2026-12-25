// local-draft.test.js proves the helper. This file proves the screens use it,
// and use it the safe way round: a correct helper called in the wrong order is
// the bug the PR review found.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (file) => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
const memory = read("routes/_authed/patient/memories.new.jsx");
const onboarding = read("components/onboarding/OnboardingForm.jsx");

test("neither form talks to localStorage directly any more", () => {
  for (const [name, text] of [["memory form", memory], ["onboarding form", onboarding]]) {
    assert.ok(!/localStorage/.test(text), `${name} reads or writes storage without the draft helper`);
  }
});

test("the memory form persists only behind canPersist, with the loaded scope held in state", () => {
  assert.match(memory, /const \[loadedScope, setLoadedScope\] = useState\(null\)/, "a ref here lets the persist effect run in the same commit as the restore");
  assert.match(memory, /if \(canPersist\(loadedScope, scope\)\) writeDraft\(/);
  assert.equal((memory.match(/writeDraft\(/g) || []).length, 1, "a second, unguarded write");
  assert.ok(!/loaded\.current/.test(memory), "the ref-based guard is back");
});

test("the memory form drops the recording and the photograph when the scope changes", () => {
  const effect = memory.slice(memory.indexOf("const changed ="), memory.indexOf("setLoadedScope(scope)"));
  assert.match(effect, /setClip\(null\)/);
  assert.match(effect, /setPhoto\(null\)/);
});

test("the memory form clears its draft on a successful save and on the person's own request, and nowhere else", () => {
  assert.equal((memory.match(/clearDraft\(/g) || []).length, 2);
  const failure = memory.slice(memory.indexOf("onError:"), memory.indexOf("const submit"));
  assert.ok(!/clearDraft|writeDraft/.test(failure), "a failed save must leave the draft for the retry");
});

test("the onboarding form never writes the agreement, and resets it when the account changes", () => {
  assert.match(onboarding, /setForm\(\(current\) => \(\{ \.\.\.initial, timezone: current\.timezone, \.\.\.\(draft \|\| \{\}\) \}\)\)/, "the form must start from blank for each account");
  assert.match(onboarding, /confirmed_authority: false/);
  // The tick goes through setForm directly, never through the function that stores a draft.
  const tick = onboarding.slice(onboarding.indexOf("onCheckedChange"), onboarding.indexOf("{...field(\"authority\")}"));
  assert.ok(!/update\(|writeDraft/.test(tick));
});

test("the onboarding form offers a visible way to discard a restored draft, and clears on success", () => {
  assert.match(onboarding, /restored \?/);
  assert.match(onboarding, /clearDraft\(deviceStorage\(\), "onboarding", userId\);\s+setForm\(\{ \.\.\.initial/);
  const success = onboarding.slice(onboarding.indexOf("onSuccess:"), onboarding.indexOf("onError:"));
  assert.match(success, /clearDraft\(/);
});

test("signing out, a rejected session and a care-space switch all sweep the prefix drafts live under", () => {
  for (const file of ["lib/useSignOut.js", "lib/query-client.js", "lib/useSwitchCareSpace.js"]) assert.match(read(file), /clearOfflineCopies\(\)/, file);
});

test("every signed-in load sweeps expired drafts and another account's drafts", () => {
  assert.match(read("routes/_authed.jsx"), /sweepDrafts\(deviceStorage\(\), \{ userId: user\.id \}\)/);
});

test("the screens say what is and is not kept", () => {
  const english = JSON.parse(read("locales/en.json"));
  assert.match(english.memoryDraftKept, /recording or a photograph is not kept/i);
  assert.match(english.onbDraftRestored, /agreement are not kept/i);
  assert.match(memory, /t\("memoryDraftKept"\)/);
  assert.match(onboarding, /t\("onbDraftRestored"\)/);
});
