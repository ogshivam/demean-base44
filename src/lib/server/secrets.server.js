import { secrets } from "base44:runtime";

/**
 * Read a platform secret. An unset secret and an unreadable store both mean
 * "not configured", so a caller can fail closed instead of guessing.
 */
export function readSecret(name) {
  try {
    return String(secrets.get(name) || "");
  } catch {
    return "";
  }
}