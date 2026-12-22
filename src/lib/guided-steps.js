/**
 * Pure step-index arithmetic for guided routine mode. No `@/` alias, no
 * server import, so this stays unit testable under plain `node --test`
 * exactly like `routine-log-pick.js`.
 */

/** Clamp any index into range for a step list of `total` steps (0 when empty). */
export function clampStep(index, total) {
  if (!Number.isFinite(index) || total <= 0) return 0;
  return Math.min(Math.max(0, Math.trunc(index)), total - 1);
}

export function nextStep(index, total) {
  return clampStep(index, total) + (clampStep(index, total) < total - 1 ? 1 : 0);
}

export function previousStep(index, total) {
  return clampStep(index, total) - (clampStep(index, total) > 0 ? 1 : 0);
}

export function isLastStep(index, total) {
  return total > 0 && clampStep(index, total) === total - 1;
}

export const ASSISTANCE_LEVELS = ["alone", "prompted", "helped"];

export function isAssistanceLevel(value) {
  return ASSISTANCE_LEVELS.includes(value);
}
