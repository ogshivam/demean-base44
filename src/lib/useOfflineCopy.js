import { useEffect, useState } from "react";

/**
 * Keeps the last successful screen on the device itself, so a patient whose
 * connection drops still sees the day they were already shown. Nothing leaves
 * the device and nothing is shared: it is the same content they just saw.
 */
export function useOfflineCopy(key, data) {
  const [saved, setSaved] = useState(null);

  useEffect(() => {
    if (!data) return;
    try {
      window.localStorage.setItem(key, JSON.stringify({ saved_at: Date.now(), data }));
    } catch {
      // Storage disabled or full: the screen simply stays online-only.
    }
  }, [key, data]);

  useEffect(() => {
    if (data) {
      setSaved(null);
      return;
    }
    try {
      const raw = window.localStorage.getItem(key);
      setSaved(raw ? JSON.parse(raw) : null);
    } catch {
      setSaved(null);
    }
  }, [key, data]);

  return saved;
}