/**
 * A label for a key that is parked in docs/pending-keys-caregiver.json and not
 * in the locale files yet.
 *
 * `translate` falls back to the key itself, never to an empty string - that
 * `|| key` is deliberate, so a key arriving from the server can never
 * white-screen a screen. The consequence here is that `t(key) || "Daily care"`
 * silently resolves to the string "navGroupDailyCare", which is what the
 * caregiver's navigation rail rendered in a browser. Comparing against the key
 * is the only way to tell a real translation from the fallback.
 *
 * Delete the second argument - and this helper's callers - once the keys merge.
 */
export const pendingLabel = (t, key, english) => {
  const value = t(key);
  return value === key ? english : value;
};
