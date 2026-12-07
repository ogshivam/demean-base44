export const IDLE_LIMIT_MS = 30 * 60 * 1000;
export const IDLE_WARNING_MS = 2 * 60 * 1000;

export function idleState(lastActivity, now = Date.now()) {
  const remaining = Math.max(0, IDLE_LIMIT_MS - Math.max(0, now - lastActivity));
  return remaining === 0 ? "expired" : remaining <= IDLE_WARNING_MS ? "warning" : "active";
}
