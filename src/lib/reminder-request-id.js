/**
 * The request id that makes saving a reminder safely retryable.
 *
 * It is derived from the reminder's own fields, so a retry of the same reminder
 * reuses the same id — after a lost response, a double tap or a reload — while
 * editing the reminder becomes a different request. The id is kept in the tab
 * for the length of the attempt and cleared once the server confirms.
 */

export async function reminderRequestId(fields) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(fields)));
  const fingerprint = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const storageKey = `demean.reminder.request.${fingerprint}`;

  const stored = typeof sessionStorage !== "undefined" ? sessionStorage.getItem(storageKey) : null;
  if (stored) return { requestId: stored, storageKey };

  const requestId = crypto.randomUUID();
  if (typeof sessionStorage !== "undefined") sessionStorage.setItem(storageKey, requestId);
  return { requestId, storageKey };
}

export function forgetReminderRequest(storageKey) {
  if (typeof sessionStorage !== "undefined" && storageKey) sessionStorage.removeItem(storageKey);
}