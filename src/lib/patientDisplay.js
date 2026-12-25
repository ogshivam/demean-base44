/**
 * The patient's display preference as it is stored on the device. Kept apart
 * from the React provider so the QA harness's copy of these values can be
 * checked against the real ones (tests/qa-harness.test.js): a harness that
 * writes a key the app does not read verifies nothing.
 */
export const PATIENT_DISPLAY_KEY = "demean:patient-display";

// Scaling the document root lets every existing rem-based size — text, spacing,
// buttons, dialogs — grow together, so no styling is duplicated per size.
export const TEXT_SIZE_SCALE = {
  standard: "100%",
  large: "112.5%",
  xlarge: "125%",
};

export const DISPLAY_DEFAULTS = { textSize: "standard", contrast: false };

/** A stored preference made safe: unknown sizes and non-boolean contrast fall back. */
export function parseDisplayPreference(raw) {
  let saved = null;
  try {
    saved = typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    saved = null;
  }
  if (!saved || typeof saved !== "object") return { ...DISPLAY_DEFAULTS };
  return {
    textSize: Object.hasOwn(TEXT_SIZE_SCALE, saved.textSize) ? saved.textSize : DISPLAY_DEFAULTS.textSize,
    contrast: saved.contrast === true,
  };
}
