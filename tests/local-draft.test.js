import test from "node:test";
import assert from "node:assert/strict";
import {
  DRAFT_TTL,
  MEMORY_DRAFT_FIELDS,
  ONBOARDING_DRAFT_FIELDS,
  canPersist,
  clearDraft,
  draftKey,
  readDraft,
  sweepDrafts,
  validateOnboarding,
  writeDraft,
} from "../src/lib/localDraft.js";
import { OFFLINE_PREFIX } from "../src/lib/useOfflineCopy.js";

/** localStorage as the browser gives it, small enough to reason about. */
function fakeStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    get length() { return data.size; },
    key: (index) => [...data.keys()][index] ?? null,
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
    keys: () => [...data.keys()],
  };
}
const refusing = { get length() { throw new Error("denied"); }, key() { throw new Error("denied"); }, getItem() { throw new Error("denied"); }, setItem() { throw new Error("denied"); }, removeItem() { throw new Error("denied"); } };

const NOW = Date.UTC(2026, 11, 25, 10, 0, 0);
const HOUR = 60 * 60 * 1000;
const words = { title: "The orchard", story: "We picked apples every autumn." };

/**
 * The memory form's two effects, replayed in the order React runs them, so the
 * ordering bugs can be shown without a browser: on each commit the restore
 * effect runs first, then the persist effect, both seeing that render's values.
 */
function memoryForm(storage) {
  let state = { title: "", story: "", loadedScope: null };
  let previous = null;
  const commit = (scope) => {
    const rendered = { ...state };
    // Restore effect: only when the scope changed.
    if (scope !== previous) {
      const changed = previous !== null;
      previous = scope;
      if (!scope) state = { ...state, loadedScope: null };
      else {
        const draft = readDraft(storage, "memory", scope, MEMORY_DRAFT_FIELDS, NOW);
        state = { ...state, ...(draft || (changed ? { title: "", story: "" } : {})), loadedScope: scope };
      }
    }
    // Persist effect: sees the values of the render that was committed.
    if (canPersist(rendered.loadedScope, scope)) writeDraft(storage, "memory", scope, MEMORY_DRAFT_FIELDS, rendered, NOW);
  };
  return {
    render: (scope) => { commit(scope); commit(scope); },
    type: (scope, values) => { state = { ...state, ...values }; commit(scope); },
    get state() { return state; },
  };
}

test("draft keys sit under the prefix that sign-out and a care-space switch sweep", () => {
  assert.ok(draftKey("memory", "user-1:space-1").startsWith(OFFLINE_PREFIX));
  assert.ok(draftKey("onboarding", "user-1").startsWith(OFFLINE_PREFIX));
});

test("a draft comes back for the scope it was written in and no other", () => {
  const storage = fakeStorage();
  writeDraft(storage, "memory", "user-1:space-1", MEMORY_DRAFT_FIELDS, words, NOW);
  assert.deepEqual(readDraft(storage, "memory", "user-1:space-1", MEMORY_DRAFT_FIELDS, NOW), words);
  assert.equal(readDraft(storage, "memory", "user-2:space-1", MEMORY_DRAFT_FIELDS, NOW), null, "another account on the same device");
  assert.equal(readDraft(storage, "memory", "user-1:space-2", MEMORY_DRAFT_FIELDS, NOW), null, "the same account in another care space");
  assert.equal(readDraft(storage, "memory", null, MEMORY_DRAFT_FIELDS, NOW), null, "nobody signed in");
});

test("the first empty render does not delete a draft that is waiting to be restored", () => {
  const storage = fakeStorage();
  writeDraft(storage, "memory", "user-1:space-1", MEMORY_DRAFT_FIELDS, words, NOW);
  const key = draftKey("memory", "user-1:space-1");
  const removals = [];
  const watched = { ...storage, get length() { return storage.length; }, removeItem: (name) => { removals.push(name); storage.removeItem(name); } };

  const form = memoryForm(watched);
  form.render("user-1:space-1");

  assert.deepEqual(removals, [], "the saved draft was removed during the restore");
  assert.deepEqual({ title: form.state.title, story: form.state.story }, words);
  assert.ok(storage.getItem(key), "the draft is still on the device after it was restored");
});

test("the scope arriving late does not write empty fields over a draft either", () => {
  const storage = fakeStorage();
  writeDraft(storage, "memory", "user-1:space-1", MEMORY_DRAFT_FIELDS, words, NOW);
  const form = memoryForm(storage);
  form.render(null);
  form.render(null);
  form.render("user-1:space-1");
  assert.deepEqual(readDraft(storage, "memory", "user-1:space-1", MEMORY_DRAFT_FIELDS, NOW), words);
});

test("changing care space never writes the old words under the new scope", () => {
  const storage = fakeStorage();
  const form = memoryForm(storage);
  form.render("user-1:space-1");
  form.type("user-1:space-1", words);
  form.render("user-1:space-2");

  assert.equal(readDraft(storage, "memory", "user-1:space-2", MEMORY_DRAFT_FIELDS, NOW), null, "space-1's words were stored under space-2");
  assert.deepEqual({ title: form.state.title, story: form.state.story }, { title: "", story: "" }, "space-1's words are still on screen in space-2");
  assert.deepEqual(readDraft(storage, "memory", "user-1:space-1", MEMORY_DRAFT_FIELDS, NOW), words, "space-1's own draft was lost");
});

test("changing account never writes the old words under the new account", () => {
  const storage = fakeStorage();
  const form = memoryForm(storage);
  form.render("user-1:space-1");
  form.type("user-1:space-1", words);
  form.render("user-2:space-1");
  assert.equal(readDraft(storage, "memory", "user-2:space-1", MEMORY_DRAFT_FIELDS, NOW), null);
});

test("canPersist refuses until the active scope's own draft has been read", () => {
  assert.equal(canPersist(null, "a"), false, "first render");
  assert.equal(canPersist("a", "b"), false, "the render in which the scope changes");
  assert.equal(canPersist("a", null), false, "signed out");
  assert.equal(canPersist("a", "a"), true);
});

test("a draft expires, and an expired one is deleted when it is looked at", () => {
  const storage = fakeStorage();
  writeDraft(storage, "memory", "u:s", MEMORY_DRAFT_FIELDS, words, NOW);
  writeDraft(storage, "onboarding", "u", ONBOARDING_DRAFT_FIELDS, { preferred_name: "Asha" }, NOW);

  assert.ok(readDraft(storage, "onboarding", "u", ONBOARDING_DRAFT_FIELDS, NOW + DRAFT_TTL.onboarding - 1));
  assert.equal(readDraft(storage, "onboarding", "u", ONBOARDING_DRAFT_FIELDS, NOW + DRAFT_TTL.onboarding + 1), null);
  assert.equal(storage.getItem(draftKey("onboarding", "u")), null, "the expired draft is still on the device");

  assert.ok(readDraft(storage, "memory", "u:s", MEMORY_DRAFT_FIELDS, NOW + DRAFT_TTL.memory - 1));
  assert.equal(readDraft(storage, "memory", "u:s", MEMORY_DRAFT_FIELDS, NOW + DRAFT_TTL.memory + 1), null);
  assert.equal(storage.getItem(draftKey("memory", "u:s")), null);
});

test("an onboarding draft lives for a day at most; a memory draft for a week at most", () => {
  assert.ok(DRAFT_TTL.onboarding <= 24 * HOUR);
  assert.ok(DRAFT_TTL.memory <= 7 * 24 * HOUR);
});

test("a draft with no date, a date in the future, or unreadable contents is deleted, not trusted", () => {
  const key = draftKey("memory", "u:s");
  for (const bad of [JSON.stringify({ title: "old shape" }), JSON.stringify({ savedAt: NOW + HOUR, values: words }), JSON.stringify({ savedAt: NOW }), "{not json"]) {
    const storage = fakeStorage({ [key]: bad });
    assert.equal(readDraft(storage, "memory", "u:s", MEMORY_DRAFT_FIELDS, NOW), null, bad);
    assert.equal(storage.getItem(key), null, `left on the device: ${bad}`);
  }
});

test("the sweep removes expired drafts, other accounts' drafts and drafts for a care space that was left", () => {
  const storage = fakeStorage({ "demean:patient-display": "{}", "demean-language": "hi", "demean:memory-draft:u1:s1": "{}", "demean:onboarding-draft:u1": "{}" });
  writeDraft(storage, "memory", "u1:s1", MEMORY_DRAFT_FIELDS, words, NOW);
  writeDraft(storage, "memory", "u1:s2", MEMORY_DRAFT_FIELDS, words, NOW);
  writeDraft(storage, "memory", "u2:s1", MEMORY_DRAFT_FIELDS, words, NOW);
  writeDraft(storage, "onboarding", "u2", ONBOARDING_DRAFT_FIELDS, { preferred_name: "Asha" }, NOW);
  writeDraft(storage, "memory", "u1:s3", MEMORY_DRAFT_FIELDS, words, NOW - DRAFT_TTL.memory - HOUR);

  // u1 is signed in and now belongs to s1 only: membership of s2 was revoked.
  sweepDrafts(storage, { userId: "u1", spaceIds: ["s1"], now: NOW });

  assert.deepEqual(storage.keys().sort(), ["demean-language", "demean:patient-display", draftKey("memory", "u1:s1")].sort());
});

test("with nobody signed in the sweep still removes what has expired, and only that", () => {
  const storage = fakeStorage();
  writeDraft(storage, "memory", "u1:s1", MEMORY_DRAFT_FIELDS, words, NOW);
  writeDraft(storage, "onboarding", "u2", ONBOARDING_DRAFT_FIELDS, { preferred_name: "Asha" }, NOW - 2 * DRAFT_TTL.onboarding);
  assert.equal(sweepDrafts(storage, { now: NOW }), 1);
  assert.deepEqual(storage.keys(), [draftKey("memory", "u1:s1")]);
});

test("only the listed fields are ever stored: never the agreement, the email, the birth year or the legal name", () => {
  const storage = fakeStorage();
  const form = { space_name: "", preferred_name: "Asha", full_name: "Asha Rao", birth_year: "1941", home_town: "Pune", about: "Loves the garden", timezone: "Asia/Kolkata", patient_email: "asha@example.com", confirmed_authority: true };
  writeDraft(storage, "onboarding", "u1", ONBOARDING_DRAFT_FIELDS, form, NOW);

  const raw = storage.getItem(draftKey("onboarding", "u1"));
  for (const secret of ["confirmed_authority", "asha@example.com", "1941", "Asha Rao", "patient_email", "birth_year", "full_name"]) assert.ok(!raw.includes(secret), `stored: ${secret}`);
  assert.deepEqual(readDraft(storage, "onboarding", "u1", ONBOARDING_DRAFT_FIELDS, NOW), { space_name: "", preferred_name: "Asha", home_town: "Pune", about: "Loves the garden" });
});

test("consent planted in storage by hand is not restored", () => {
  const key = draftKey("onboarding", "u1");
  const storage = fakeStorage({ [key]: JSON.stringify({ savedAt: NOW, values: { preferred_name: "Asha", confirmed_authority: true, patient_email: "x@example.com" } }) });
  const draft = readDraft(storage, "onboarding", "u1", ONBOARDING_DRAFT_FIELDS, NOW);
  assert.deepEqual(Object.keys(draft).sort(), Object.keys(ONBOARDING_DRAFT_FIELDS).sort());
  assert.ok(!("confirmed_authority" in draft));
});

test("the memory draft holds words only: a recording or a photograph cannot be written", () => {
  const storage = fakeStorage();
  writeDraft(storage, "memory", "u:s", MEMORY_DRAFT_FIELDS, { ...words, clip: { blob: "audio" }, photo: { file_uri: "private://x", preview: "blob:1" } }, NOW);
  const raw = storage.getItem(draftKey("memory", "u:s"));
  assert.ok(!/clip|photo|file_uri|blob/.test(raw), raw);
});

test("a draft with no words is removed, and clearing removes it at once", () => {
  const storage = fakeStorage();
  writeDraft(storage, "memory", "u:s", MEMORY_DRAFT_FIELDS, words, NOW);
  writeDraft(storage, "memory", "u:s", MEMORY_DRAFT_FIELDS, { title: "  ", story: "" }, NOW);
  assert.deepEqual(storage.keys(), []);
  writeDraft(storage, "memory", "u:s", MEMORY_DRAFT_FIELDS, words, NOW);
  clearDraft(storage, "memory", "u:s");
  assert.deepEqual(storage.keys(), []);
});

test("a failed save keeps the draft for the retry", () => {
  const storage = fakeStorage();
  const form = memoryForm(storage);
  form.render("u:s");
  form.type("u:s", words);
  // The save fails: nothing clears the draft, and a reload still finds it.
  const reloaded = memoryForm(storage);
  reloaded.render("u:s");
  assert.deepEqual({ title: reloaded.state.title, story: reloaded.state.story }, words);
});

test("a device that refuses storage breaks nothing", () => {
  for (const storage of [null, refusing]) {
    assert.equal(readDraft(storage, "memory", "u:s", MEMORY_DRAFT_FIELDS, NOW), null);
    assert.equal(writeDraft(storage, "memory", "u:s", MEMORY_DRAFT_FIELDS, words, NOW), false);
    assert.doesNotThrow(() => clearDraft(storage, "memory", "u:s"));
    assert.equal(sweepDrafts(storage, { userId: "u", now: NOW }), 0);
  }
});

test("over-long stored text is cut to the field's limit when read back", () => {
  const storage = fakeStorage({ [draftKey("memory", "u:s")]: JSON.stringify({ savedAt: NOW, values: { title: "x".repeat(500), story: "y".repeat(9000) } }) });
  const draft = readDraft(storage, "memory", "u:s", MEMORY_DRAFT_FIELDS, NOW);
  assert.equal(draft.title.length, 160);
  assert.equal(draft.story.length, 6000);
});

test("onboarding validation: a name and the agreement are required, in field order", () => {
  const valid = { preferred_name: "Asha", birth_year: "", patient_email: "", confirmed_authority: true };
  assert.deepEqual(validateOnboarding(valid, 2026), {});
  assert.deepEqual(Object.keys(validateOnboarding({ preferred_name: "  ", birth_year: "19", patient_email: "nope", confirmed_authority: false }, 2026)), ["preferred_name", "birth_year", "patient_email", "authority"]);
  assert.deepEqual(validateOnboarding({ ...valid, confirmed_authority: "true" }, 2026), { authority: "onbAuthorityRequired" }, "only a real tick counts");
});

test("onboarding validation: birth year and email boundaries", () => {
  const base = { preferred_name: "Asha", confirmed_authority: true };
  for (const year of ["1900", "1943", "2026"]) assert.deepEqual(validateOnboarding({ ...base, birth_year: year }, 2026), {}, year);
  for (const year of ["1899", "2027", "194", "19430", "19a3", "१९४३"]) assert.equal(validateOnboarding({ ...base, birth_year: year }, 2026).birth_year, "onbYearInvalid", year);
  for (const email of ["a@b.co", " asha@example.com "]) assert.deepEqual(validateOnboarding({ ...base, patient_email: email }, 2026), {}, email);
  for (const email of ["asha", "asha@", "@example.com", "a b@example.com", "asha@example"]) assert.equal(validateOnboarding({ ...base, patient_email: email }, 2026).patient_email, "onbEmailInvalid", email);
});
