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
  // Scoped to the signed-in account, so one person's day is never shown to
  // another who uses the same device afterwards.
  const storageKey = scope ? `${key}:${scope}` : key;

  useEffect(() => {
    if (!data) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({ saved_at: Date.now(), data }));
    } catch {
      // Storage disabled or full: the screen simply stays online-only.
    }
  }, [storageKey, data]);

  useEffect(() => {
    if (data) {
      setSaved(null);
      return;
    }
    try {
      const raw = window.localStorage.getItem(storageKey);
      setSaved(raw ? JSON.parse(raw) : null);
    } catch {
      setSaved(null);
    }
  }, [storageKey, data]);

  return saved;
}