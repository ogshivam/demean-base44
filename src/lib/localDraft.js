/**
 * Words kept on the device while a form is being written, so an interrupted
 * person does not have to write them twice.
 *
 * What this file guarantees, and tests/local-draft.test.js checks:
 *  - a draft is only ever stored under the account (and care space) it was
 *    written in, and is never read back for another one;
 *  - only the named text fields are stored. A consent tick, a recording and a
 *    photograph are not text fields and can never be written here;
 *  - a draft has a short life. An expired or unreadable one is deleted the
 *    moment anything looks at it;
 *  - once a different account is signed in on the device, the previous
 *    account's drafts are deleted, not merely hidden.
 *
 * No React and no path aliases: the tests import this file directly.
 */

// Every key sits under the prefix that sign-out and a care-space switch sweep
// (OFFLINE_PREFIX in useOfflineCopy.js; a test pins the two together).
const PREFIX = "demean:draft:";
// Keys written by the first version of this feature, which carried no date and
// so could never expire. They are deleted on sight.
const LEGACY = /^demean:(memory|onboarding)-draft:/;

const HOUR = 60 * 60 * 1000;

/** How long each kind of draft may stay on the device. */
export const DRAFT_TTL = {
  // A story may be told across several sittings in a week.
  memory: 7 * 24 * HOUR,
  // Details of another person, written by someone who has not yet created a
  // care space: kept only long enough to survive an interruption.
  onboarding: 24 * HOUR,
};

export const draftKey = (kind, scope) => `${PREFIX}${kind}:${scope}`;

/** localStorage, or null where the browser refuses it (private windows, policy). */
export function deviceStorage() {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

const remove = (storage, key) => {
  try {
    storage.removeItem(key);
  } catch {
    // Nothing to remove.
  }
};

const hasWords = (values) => Object.values(values).some((value) => value.trim());

/**
 * The draft for one scope, or null. `fields` maps each stored field to its
 * longest allowed length; anything else found in storage is ignored.
 */
export function readDraft(storage, kind, scope, fields, now = Date.now()) {
  if (!storage || !scope) return null;
  const key = draftKey(kind, scope);
  try {
    const saved = JSON.parse(storage.getItem(key) || "null");
    if (!saved || typeof saved !== "object") return null;
    const fresh = Number.isFinite(saved.savedAt) && saved.savedAt <= now && now - saved.savedAt <= DRAFT_TTL[kind];
    if (!fresh || !saved.values || typeof saved.values !== "object") {
      remove(storage, key);
      return null;
    }
    const values = Object.fromEntries(
      Object.entries(fields).map(([name, max]) => [name, typeof saved.values[name] === "string" ? saved.values[name].slice(0, max) : ""]),
    );
    return hasWords(values) ? values : null;
  } catch {
    remove(storage, key);
    return null;
  }
}

/** Stores the named fields only. A draft with no words in it is removed. */
export function writeDraft(storage, kind, scope, fields, source, now = Date.now()) {
  if (!storage || !scope) return false;
  const key = draftKey(kind, scope);
  const values = Object.fromEntries(Object.keys(fields).map((name) => [name, typeof source[name] === "string" ? source[name] : ""]));
  try {
    if (!hasWords(values)) {
      storage.removeItem(key);
      return false;
    }
    storage.setItem(key, JSON.stringify({ savedAt: now, values }));
    return true;
  } catch {
    // Storage is optional: the form still works, it just cannot be resumed.
    return false;
  }
}

export function clearDraft(storage, kind, scope) {
  if (storage && scope) remove(storage, draftKey(kind, scope));
}

/**
 * Whether what is on screen may be written to `scope`. Only once that scope's
 * own draft has been read back: before then the fields hold either nothing
 * (the first render) or another scope's words (the render in which the account
 * or care space changes), and writing either would destroy or leak a draft.
 */
export const canPersist = (loadedScope, scope) => Boolean(scope) && loadedScope === scope;

/**
 * Deletes drafts that should no longer be on this device:
 *  - expired or unreadable ones, whoever wrote them;
 *  - any written by a different account than the one now signed in;
 *  - this account's drafts for a care space it no longer belongs to
 *    (`spaceIds` is the list the server just returned).
 * Returns how many were removed.
 */
export function sweepDrafts(storage, { userId = null, spaceIds = null, now = Date.now() } = {}) {
  if (!storage) return 0;
  let removed = 0;
  try {
    const keys = [];
    for (let index = 0; index < storage.length; index += 1) keys.push(storage.key(index));
    for (const key of keys) {
      if (!key) continue;
      if (LEGACY.test(key)) { remove(storage, key); removed += 1; continue; }
      if (!key.startsWith(PREFIX)) continue;
      const [kind, owner, space] = key.slice(PREFIX.length).split(":");
      let keep = Object.hasOwn(DRAFT_TTL, kind);
      if (keep) {
        try {
          const saved = JSON.parse(storage.getItem(key) || "null");
          keep = Boolean(saved) && Number.isFinite(saved.savedAt) && saved.savedAt <= now && now - saved.savedAt <= DRAFT_TTL[kind];
        } catch {
          keep = false;
        }
      }
      if (keep && userId && owner !== String(userId)) keep = false;
      if (keep && userId && kind === "memory" && Array.isArray(spaceIds) && !spaceIds.map(String).includes(space)) keep = false;
      if (!keep) { remove(storage, key); removed += 1; }
    }
  } catch {
    // A device that refuses storage has nothing to sweep.
  }
  return removed;
}

/** The fields of an unfinished memory that can be kept: its words, nothing else. */
export const MEMORY_DRAFT_FIELDS = { title: 160, story: 6000 };

/**
 * The onboarding fields that are kept. Deliberately not: the legal name, the
 * year of birth and the person's email address (identifiers that take seconds
 * to retype), the timezone (re-detected) and the agreement (consent is given
 * by a person looking at the sentence, never restored).
 */
export const ONBOARDING_DRAFT_FIELDS = { space_name: 80, preferred_name: 60, home_town: 120, about: 2000 };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * What stops the onboarding form being sent, as translation keys by field, in
 * the order the fields appear so the first one can take focus.
 */
export function validateOnboarding(form, thisYear = new Date().getFullYear()) {
  const found = {};
  if (!String(form.preferred_name || "").trim()) found.preferred_name = "onbNameRequired";
  const year = String(form.birth_year || "").trim();
  if (year && !(/^\d{4}$/.test(year) && Number(year) >= 1900 && Number(year) <= thisYear)) found.birth_year = "onbYearInvalid";
  const email = String(form.patient_email || "").trim();
  if (email && !EMAIL.test(email)) found.patient_email = "onbEmailInvalid";
  if (form.confirmed_authority !== true) found.authority = "onbAuthorityRequired";
  return found;
}
