// The app's own device preferences, as the harness writes and checks them.
// These values are copies: tests/qa-harness.test.js fails if they drift from
// src/lib/patientDisplay.js or src/lib/language.jsx. A harness that writes a
// key the app does not read verifies nothing, and reports a pass while doing so.
const PATIENT_DISPLAY_KEY = "demean:patient-display";
const LANGUAGE_KEY = "demean-language";

// Percent of the browser's default root size, per text size.
const TEXT_SIZES = { standard: 100, large: 112.5, xlarge: 125 };
const LANGUAGES = ["en", "hi", "mr"];

// Four different things that are all called "high contrast":
//   standard     the app as shipped
//   app-high     the patient's own high-contrast choice (data-patient-contrast)
//   system-more  the operating system's "increase contrast" (prefers-contrast: more)
//   forced       forced colours, e.g. Windows contrast themes (forced-colors: active)
const APPEARANCES = ["standard", "app-high", "system-more", "forced"];

/** The object the app stores under PATIENT_DISPLAY_KEY for a requested mode. */
function displayPreference({ textSize = "standard", appearance = "standard" } = {}) {
  if (!Object.hasOwn(TEXT_SIZES, textSize)) throw new Error(`Unknown text size "${textSize}". Use: ${Object.keys(TEXT_SIZES).join(", ")}`);
  if (!APPEARANCES.includes(appearance)) throw new Error(`Unknown appearance "${appearance}". Use: ${APPEARANCES.join(", ")}`);
  return { textSize, contrast: appearance === "app-high" };
}

/** What Playwright's emulateMedia must be given for an appearance. */
function mediaFor(appearance) {
  return {
    contrast: appearance === "system-more" ? "more" : "no-preference",
    forcedColors: appearance === "forced" ? "active" : "none",
  };
}

const expectedRootPx = (textSize, browserDefault = 16) => (browserDefault * TEXT_SIZES[textSize]) / 100;

/**
 * Compares what was asked for with what the page actually shows.
 * `observed` comes from the probe: { textSizeAttr, rootFontPx, contrastAttr,
 * prefersContrastMore, forcedColors }.
 * The patient's text size and contrast only exist on patient screens, so a
 * non-standard request anywhere else is "not applicable", never a pass.
 */
function checkDisplay(requested, observed, { patientRoute }) {
  const textSize = requested.textSize || "standard";
  const appearance = requested.appearance || "standard";
  const mismatches = [];
  const asksPatientSetting = textSize !== "standard" || appearance === "app-high";
  if (asksPatientSetting && !patientRoute) return { applicable: false, mismatches };

  if (patientRoute) {
    if (observed.textSizeAttr !== textSize) mismatches.push(`data-patient-text-size is ${JSON.stringify(observed.textSizeAttr)}, asked for "${textSize}"`);
    const want = expectedRootPx(textSize);
    if (!(Math.abs(Number(observed.rootFontPx) - want) <= 0.5)) mismatches.push(`root font size is ${observed.rootFontPx}px, "${textSize}" is ${want}px`);
    const wantContrast = appearance === "app-high" ? "high" : null;
    if ((observed.contrastAttr || null) !== wantContrast) mismatches.push(`data-patient-contrast is ${JSON.stringify(observed.contrastAttr || null)}, expected ${JSON.stringify(wantContrast)}`);
  }
  if (Boolean(observed.prefersContrastMore) !== (appearance === "system-more")) mismatches.push(`prefers-contrast: more is ${Boolean(observed.prefersContrastMore)}, expected ${appearance === "system-more"}`);
  if (Boolean(observed.forcedColors) !== (appearance === "forced")) mismatches.push(`forced-colors: active is ${Boolean(observed.forcedColors)}, expected ${appearance === "forced"}`);
  return { applicable: true, mismatches };
}

/**
 * The language the page is really in. A signed-in account's saved
 * preferred_language overrides the device setting (src/lib/language.jsx), so
 * the request proves nothing: only the hydrated page does.
 * `observed`: { lang, devanagariShare, untranslated[] }.
 */
function checkLanguage(requested, observed) {
  const mismatches = [];
  if (!requested) return { mismatches };
  if (!LANGUAGES.includes(requested)) throw new Error(`Unknown language "${requested}". Use: ${LANGUAGES.join(", ")}`);
  if (observed.lang !== requested) mismatches.push(`document language is ${JSON.stringify(observed.lang)}, asked for "${requested}"`);
  const share = Number(observed.devanagariShare);
  // Brand names, email addresses and care data stay in Latin script, so the
  // bar is low: it catches a page that is simply still in English.
  if (requested !== "en" && Number.isFinite(share) && share < 0.35) mismatches.push(`only ${Math.round(share * 100)}% of the visible letters are Devanagari`);
  if (requested === "en" && Number.isFinite(share) && share > 0.5) mismatches.push(`${Math.round(share * 100)}% of the visible letters are Devanagari on a page asked for in English`);
  return { mismatches };
}

module.exports = { PATIENT_DISPLAY_KEY, LANGUAGE_KEY, TEXT_SIZES, LANGUAGES, APPEARANCES, displayPreference, mediaFor, expectedRootPx, checkDisplay, checkLanguage };
