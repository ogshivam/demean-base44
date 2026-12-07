import { useEffect, useState } from "react";

/** Every screen kept on the device uses this prefix, so signing out can clear them all. */
export const OFFLINE_PREFIX = "demean:";

export function clearOfflineCopies() {
  try {
    const keys = [];
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (key && key.startsWith(OFFLINE_PREFIX)) keys.push(key);
    }
    keys.forEach((key) => window.localStorage.removeItem(key));
  } catch {
    // No storage to clear.
  }
}

/**
 * Keeps the last successful screen on the device itself, so a patient whose
 * connection drops still sees the day they were already shown. Nothing leaves
 * the device and nothing is shared: it is the same content they just saw.
 */
export function useOfflineCopy(key, data, scope) {
  const [saved, setSaved] = useState(null);
  // Scoped to the signed-in account *and* the care space, so neither another
  // person on the same device nor another care space's day is ever shown here.
  // With no scope yet (identity or space still resolving) nothing is read or
  // written, so a copy can never be picked up before it is known whose it is.
  const storageKey = scope ? `${key}:${scope}` : null;

  useEffect(() => {
    if (!storageKey || !data) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({ saved_at: Date.now(), data }));
    } catch {
      // Storage disabled or full: the screen simply stays online-only.
    }
  }, [storageKey, data]);

  useEffect(() => {
    if (!storageKey || data) {
      setSaved(null);
      return;
    }
    try {
      const raw = window.localStorage.getItem(storageKey);
      const value = raw ? JSON.parse(raw) : null;
      if (value && (!value.saved_at || Date.now() - value.saved_at > 24 * 60 * 60 * 1000)) {
        window.localStorage.removeItem(storageKey);
        setSaved(null);
      } else {
        setSaved(value ? { key: storageKey, value } : null);
      }
    } catch {
      setSaved(null);
    }
  }, [storageKey, data]);

  // Effects run after rendering: never return the previous care space's copy
  // during the render in which the active scope changes.
  return saved?.key === storageKey ? saved.value : null;
}
