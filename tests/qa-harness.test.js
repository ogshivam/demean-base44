// The QA harness is what says "verified". These tests check the harness itself:
// that it writes the preferences the app reads, and that every way a page can
// be wrong is reported as wrong. No browser: classify.js and prefs.js are pure.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { DISPLAY_DEFAULTS, PATIENT_DISPLAY_KEY, TEXT_SIZE_SCALE, parseDisplayPreference } from "../src/lib/patientDisplay.js";

const require = createRequire(import.meta.url);
const prefs = require("../tools/browser-qa/prefs.js");
const { classifyRow, classifyRequest, expectedAccess, checkRole, summarise, exitCode } = require("../tools/browser-qa/classify.js");
const { readinessFor } = require("../tools/browser-qa/readiness.js");
const source = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

// A page that is exactly what was asked for.
const good = (over = {}) => ({
  path: "/patient/today", textLength: 800, lang: "en", devanagariShare: 0, untranslated: [], rawKeys: [], loading: null, notFound: false, errorBoundary: false, errorScreen: null,
  ready: { missing: [], primaryMissing: [] }, overflow: 0, offenders: [], clipped: [], small: [], unnamed: [], hiddenByBar: null, headingSkip: null, lowContrast: [], imagesWithoutAlt: 0, brokenImages: 0,
  display: { textSizeAttr: "standard", contrastAttr: null, rootFontPx: 16, prefersContrastMore: false, forcedColors: false },
  ...over,
});
const row = (over = {}) => ({
  expected: "/patient/today", landed: "/patient/today", expectation: "allowed", patientRoute: true, nav: { error: null, httpStatus: 200 },
  measured: good(), consoleErrors: [], pageErrors: [], requests: [], requested: { role: "patient", lang: null, textSize: "standard", appearance: "standard" }, observedRole: "patient",
  ...over,
});
const codes = (result) => result.findings.map((finding) => finding.code);

// ---------------------------------------------------------------- preferences

test("the harness writes the display preference under the key the app reads", () => {
  assert.equal(prefs.PATIENT_DISPLAY_KEY, PATIENT_DISPLAY_KEY);
  // The provider must read through the same constant, not a second literal.
  assert.match(source("src/lib/PatientDisplayContext.jsx"), /getItem\(PATIENT_DISPLAY_KEY\)/);
  assert.match(source("src/lib/PatientDisplayContext.jsx"), /setItem\(PATIENT_DISPLAY_KEY,/);
});

test("the harness offers exactly the app's text sizes, at the app's scale", () => {
  assert.deepEqual(Object.keys(prefs.TEXT_SIZES), Object.keys(TEXT_SIZE_SCALE));
  for (const [size, percent] of Object.entries(prefs.TEXT_SIZES)) assert.equal(`${percent}%`, TEXT_SIZE_SCALE[size], size);
});

test("what the harness stores is what the app parses back, for every size and contrast", () => {
  for (const textSize of Object.keys(TEXT_SIZE_SCALE)) {
    for (const appearance of prefs.APPEARANCES) {
      const stored = JSON.stringify(prefs.displayPreference({ textSize, appearance }));
      assert.deepEqual(parseDisplayPreference(stored), { textSize, contrast: appearance === "app-high" }, `${textSize} / ${appearance}`);
    }
  }
});

test("a size the app does not have is refused, not silently written", () => {
  // "xl" is what the old harness wrote, under a key nothing read.
  assert.throws(() => prefs.displayPreference({ textSize: "xl" }), /Unknown text size/);
  assert.throws(() => prefs.displayPreference({ appearance: "more" }), /Unknown appearance/);
  assert.deepEqual(parseDisplayPreference(JSON.stringify({ textSize: "xl", contrast: "yes" })), DISPLAY_DEFAULTS);
  assert.deepEqual(parseDisplayPreference("{broken"), DISPLAY_DEFAULTS);
  assert.deepEqual(parseDisplayPreference(null), DISPLAY_DEFAULTS);
});

test("the harness writes the language under the key the app reads", () => {
  assert.match(source("src/lib/language.jsx"), new RegExp(`localStorage\\.getItem\\("${prefs.LANGUAGE_KEY}"\\)`));
});

test("a requested text size that is not on screen is a failure, with both values recorded", () => {
  const stale = { textSizeAttr: "standard", contrastAttr: null, rootFontPx: 16, prefersContrastMore: false, forcedColors: false };
  const result = prefs.checkDisplay({ textSize: "xlarge", appearance: "standard" }, stale, { patientRoute: true });
  assert.equal(result.applicable, true);
  assert.match(result.mismatches.join(" "), /data-patient-text-size is "standard", asked for "xlarge"/);
  assert.match(result.mismatches.join(" "), /root font size is 16px, "xlarge" is 20px/);

  const classified = classifyRow(row({ requested: { role: "patient", textSize: "xlarge", appearance: "standard" }, measured: good({ display: stale }) }));
  assert.equal(classified.status, "FAIL");
  assert.ok(codes(classified).includes("INCORRECT_DISPLAY_MODE"));
});

test("the attribute alone is not enough: the computed root size must match too", () => {
  const lying = { textSizeAttr: "large", contrastAttr: null, rootFontPx: 16, prefersContrastMore: false, forcedColors: false };
  assert.equal(prefs.checkDisplay({ textSize: "large" }, lying, { patientRoute: true }).mismatches.length, 1);
  const honest = { ...lying, rootFontPx: 18 };
  assert.deepEqual(prefs.checkDisplay({ textSize: "large" }, honest, { patientRoute: true }).mismatches, []);
});

test("the four appearances are told apart, and none passes as another", () => {
  const observed = (over) => ({ textSizeAttr: "standard", contrastAttr: null, rootFontPx: 16, prefersContrastMore: false, forcedColors: false, ...over });
  const check = (appearance, over) => prefs.checkDisplay({ textSize: "standard", appearance }, observed(over), { patientRoute: true }).mismatches;
  assert.deepEqual(check("standard", {}), []);
  assert.deepEqual(check("app-high", { contrastAttr: "high" }), []);
  assert.deepEqual(check("system-more", { prefersContrastMore: true }), []);
  assert.deepEqual(check("forced", { forcedColors: true }), []);
  // The old harness's mistake: the system preference emulated, the app's theme never on.
  assert.ok(check("app-high", { prefersContrastMore: true }).length >= 1);
  assert.ok(check("system-more", {}).length === 1);
  assert.ok(check("forced", { prefersContrastMore: true }).length === 2);
  assert.ok(check("standard", { contrastAttr: "high" }).length === 1);
  assert.deepEqual(prefs.mediaFor("app-high"), { contrast: "no-preference", forcedColors: "none" });
  assert.deepEqual(prefs.mediaFor("system-more"), { contrast: "more", forcedColors: "none" });
  assert.deepEqual(prefs.mediaFor("forced"), { contrast: "no-preference", forcedColors: "active" });
});

test("a patient display mode asked of a non-patient page is skipped, never passed", () => {
  const result = classifyRow(row({ expected: "/caregiver/dashboard", landed: "/caregiver/dashboard", patientRoute: false, requested: { role: "caregiver", textSize: "large", appearance: "app-high" }, observedRole: "caregiver" }));
  assert.equal(result.status, "SKIPPED");
});

// ------------------------------------------------------------------- language

test("a page still in English is not Hindi, whatever was requested", () => {
  // A signed-in account's preferred_language overrides the device setting.
  const result = classifyRow(row({ requested: { role: "patient", lang: "hi", textSize: "standard", appearance: "standard" }, measured: good({ lang: "en", devanagariShare: 0.01 }) }));
  assert.equal(result.status, "FAIL");
  assert.ok(codes(result).includes("INCORRECT_LANGUAGE"));
  assert.match(result.reason, /document language is "en", asked for "hi"/);
});

test("the right lang attribute over English text is still the wrong language", () => {
  const result = classifyRow(row({ requested: { role: "patient", lang: "mr", textSize: "standard", appearance: "standard" }, measured: good({ lang: "mr", devanagariShare: 0.05 }) }));
  assert.ok(codes(result).includes("INCORRECT_LANGUAGE"));
});

test("a translated page with English leftovers or raw keys is a defect that names them", () => {
  const result = classifyRow(row({ requested: { role: "patient", lang: "hi", textSize: "standard", appearance: "standard" }, measured: good({ lang: "hi", devanagariShare: 0.9, untranslated: ['"Save" (save)'], rawKeys: ["openingToday"] }) }));
  assert.equal(result.status, "DEFECT");
  assert.deepEqual(codes(result).sort(), ["RAW_TRANSLATION_KEY", "UNTRANSLATED"]);
  assert.equal(classifyRow(row({ requested: { role: "patient", lang: "hi", textSize: "standard", appearance: "standard" }, measured: good({ lang: "hi", devanagariShare: 0.9 }) })).status, "PASS");
});

// ----------------------------------------------------------------- navigation

test("a clean page passes, in every category", () => {
  const result = classifyRow(row());
  assert.equal(result.status, "PASS");
  assert.deepEqual(result.categories, { navigation: "PASS", functional: "PASS", network: "PASS", layout: "PASS", accessibility: "PASS" });
});

test("a navigation that throws is a failure, and a timeout is named as one", () => {
  const failed = classifyRow(row({ nav: { error: "failed", message: "net::ERR_CONNECTION_REFUSED" }, measured: null, landed: null }));
  assert.equal(failed.status, "FAIL");
  assert.deepEqual(codes(failed), ["NAV_FAILURE"]);
  const timeout = classifyRow(row({ nav: { error: "timeout", message: "Timeout 30000ms exceeded" }, measured: null, landed: null }));
  assert.deepEqual(codes(timeout), ["NAV_TIMEOUT"]);
  // Whatever was left on screen from the page before must not be measured as this one.
  const stale = classifyRow(row({ nav: { error: "failed" }, measured: good(), landed: "/patient/today" }));
  assert.equal(stale.status, "FAIL");
  assert.equal(stale.categories.layout, "NOT_EVALUATED");
});

test("a document that answers 404 or 500 is a failure even if it renders text", () => {
  for (const httpStatus of [404, 500]) assert.deepEqual(codes(classifyRow(row({ nav: { error: null, httpStatus } }))), ["HTTP_ERROR"]);
});

test("a login redirect is never a pass", () => {
  const result = classifyRow(row({ landed: "/login" }));
  assert.equal(result.status, "FAIL");
  assert.deepEqual(codes(result), ["LOGIN_REDIRECT"]);
});

test("being sent to another role's home is a permission denial; anywhere else is an unexpected redirect", () => {
  assert.deepEqual(codes(classifyRow(row({ expected: "/caregiver/reminders", landed: "/patient/today" }))), ["PERMISSION_DENIED"]);
  assert.deepEqual(codes(classifyRow(row({ expected: "/caregiver/reminders", landed: "/onboarding" }))), ["PERMISSION_DENIED"]);
  assert.deepEqual(codes(classifyRow(row({ landed: "/pricing" }))), ["UNEXPECTED_REDIRECT"]);
});

test("an expected refusal is EXPECTED, and distinct from both a pass and a failure", () => {
  const denied = classifyRow(row({ expected: "/caregiver/dashboard", landed: "/patient/today", expectation: "denied" }));
  assert.equal(denied.status, "EXPECTED");
  assert.equal(denied.categories.navigation, "EXPECTED");
  const anonymous = classifyRow(row({ landed: "/login", expectation: "login", requested: { role: "anon" }, observedRole: null }));
  assert.equal(anonymous.status, "EXPECTED");
});

test("a page that opens when it should have been refused is a failure", () => {
  const leak = classifyRow(row({ expected: "/caregiver/dashboard", landed: "/caregiver/dashboard", expectation: "denied", patientRoute: false }));
  assert.equal(leak.status, "FAIL");
  assert.ok(codes(leak).includes("ACCESS_NOT_DENIED"));
  const open = classifyRow(row({ expectation: "login", requested: { role: "anon" }, observedRole: null }));
  assert.ok(codes(open).includes("ACCESS_NOT_DENIED"));
});

test("the access table matches the app's guards", () => {
  const guards = source("src/lib/permissions.js");
  assert.match(guards, /canOpenCaregiverDashboard = \(role\) => role === "owner" \|\| role === "caregiver"/);
  assert.match(guards, /canOpenPatientToday = \(role\) => role === "patient" \|\| canOpenCaregiverDashboard\(role\)/);
  assert.equal(expectedAccess("anon", "caregiver"), "login");
  assert.equal(expectedAccess("anon", "public"), "any");
  assert.equal(expectedAccess("patient", "patient"), "allowed");
  assert.equal(expectedAccess("patient", "caregiver"), "denied");
  assert.equal(expectedAccess("caregiver", "patient"), "allowed");
  assert.equal(expectedAccess("caregiver", "admin"), "denied");
  assert.equal(expectedAccess("contributor", "patient"), "denied");
  assert.equal(expectedAccess("contributor", "contribute"), "allowed");
  assert.equal(expectedAccess("caregiver", "contribute"), "denied");
  assert.equal(expectedAccess("fresh", "onboarding"), "allowed");
  assert.equal(expectedAccess("caregiver", "onboarding"), "denied");
  assert.equal(expectedAccess("admin", "admin"), "allowed");
});

test("a window signed in as somebody else fails every row", () => {
  assert.equal(checkRole("patient", "patient"), null);
  assert.equal(checkRole("caregiver", "owner-or-caregiver"), null, "the landing page cannot tell these apart");
  assert.match(checkRole("patient", "owner"), /signed in as "owner", not "patient"/);
  assert.match(checkRole("fresh", "caregiver"), /not "fresh"/);
  const result = classifyRow(row({ observedRole: "owner" }));
  assert.equal(result.status, "FAIL");
  assert.ok(codes(result).includes("INCORRECT_ROLE"));
});

// ----------------------------------------------------------------- functional

test("enough text on screen is not enough: each broken state is its own failure", () => {
  const cases = {
    PERSISTENT_LOADING: { loading: 'loading screen "Opening today"' },
    MISSING_PAGE: { notFound: true },
    ERROR_SCREEN: { errorBoundary: true },
    EMPTY_RESPONSE: { textLength: 12 },
    MISSING_CONTENT: { ready: { missing: ["#companion-question"], primaryMissing: [] } },
    MISSING_PRIMARY_ACTION: { ready: { missing: [], primaryMissing: ['form button[type="submit"]'] } },
  };
  for (const [code, over] of Object.entries(cases)) {
    const result = classifyRow(row({ measured: good(over) }));
    assert.equal(result.status, "FAIL", code);
    assert.ok(codes(result).includes(code), `${code} not reported: ${codes(result)}`);
    assert.equal(result.categories.functional, "FAIL");
  }
});

test("a runtime exception and a hydration error are failures, and are told apart", () => {
  assert.deepEqual(codes(classifyRow(row({ pageErrors: ["TypeError: undefined is not a function"] }))), ["RUNTIME_EXCEPTION"]);
  assert.deepEqual(codes(classifyRow(row({ pageErrors: ["Error: Hydration failed because the server rendered HTML didn't match"] }))), ["HYDRATION_ERROR"]);
  assert.deepEqual(codes(classifyRow(row({ consoleErrors: ["Warning: Text content did not match. Server: a Client: b"] }))), ["HYDRATION_ERROR"]);
  assert.equal(classifyRow(row({ consoleErrors: ["some unrelated console noise"] })).status, "PASS");
});

test("a page the probe could not measure is a failure, not a blank pass", () => {
  assert.deepEqual(codes(classifyRow(row({ measured: null, evaluateError: "Execution context was destroyed" }))), ["PROBE_FAILED"]);
});

test("every page has a readiness assertion, and the important ones have their own", () => {
  assert.ok(readinessFor("/some/unlisted/page", "caregiver").present.length >= 2, "an unlisted page still needs a heading and its shell");
  for (const route of ["/onboarding", "/patient/today", "/patient/companion", "/patient/memories/new", "/patient/home-display", "/caregiver/dashboard", "/caregiver/reminders", "/caregiver/priority", "/caregiver/permissions", "/data"]) {
    const spec = readinessFor(route, route.split("/")[1]);
    assert.ok(spec.present.length + spec.primary.length >= 2, `${route} is only checked for existing`);
  }
});

// -------------------------------------------------------------------- network

const options = { base: "http://localhost:5173", appHosts: ["demean-care-companion.base44.app"], role: "caregiver", expectation: "allowed" };

test("a failed call to the app's own data is a failure", () => {
  const request = classifyRequest({ url: "http://localhost:5173/_serverFn/abc", status: 500, method: "POST", resourceType: "fetch" }, options);
  assert.equal(request.severity, "data");
  const result = classifyRow(row({ requests: [request] }));
  assert.equal(result.status, "FAIL");
  assert.equal(result.categories.network, "FAIL");
  assert.deepEqual(codes(result), ["DATA_LOAD_FAILED"]);
  assert.equal(classifyRequest({ url: "https://demean-care-companion.base44.app/api/entities/Memory", status: 403, method: "GET", resourceType: "xhr" }, options).severity, "data");
});

test("a failed script or stylesheet of the app is critical; a failed image is a defect", () => {
  assert.equal(classifyRequest({ url: "http://localhost:5173/assets/app.js", status: 404, resourceType: "script" }, options).severity, "critical");
  assert.equal(classifyRequest({ url: "http://localhost:5173/assets/app.css", failure: "net::ERR_FAILED", resourceType: "stylesheet" }, options).severity, "critical");
  const image = classifyRequest({ url: "http://localhost:5173/logo.png", status: 404, resourceType: "image" }, options);
  assert.equal(image.severity, "asset");
  assert.equal(classifyRow(row({ requests: [image] })).status, "DEFECT");
});

test("somebody else's failed request is recorded and does not fail the page", () => {
  const request = classifyRequest({ url: "https://www.googletagmanager.com/gtag/js", status: 503, resourceType: "script" }, options);
  assert.equal(request.severity, "info");
  const result = classifyRow(row({ requests: [request] }));
  assert.equal(result.status, "PASS");
  assert.deepEqual(codes(result), ["THIRD_PARTY_FAILED"], "it must still be on the record");
});

test("no provider is ignored wholesale: the app's own path on any host still counts", () => {
  // The old filter dropped every URL containing "google" or "favicon".
  assert.equal(classifyRequest({ url: "http://localhost:5173/api/google-calendar/sync", status: 500, method: "POST", resourceType: "fetch" }, options).severity, "data");
  assert.equal(classifyRequest({ url: "http://localhost:5173/favicon.ico", status: 404, resourceType: "other" }, options).severity, "asset");
});

test("a request the browser cancelled on navigation is not a failure", () => {
  const request = classifyRequest({ url: "http://localhost:5173/_serverFn/abc", failure: "net::ERR_ABORTED", resourceType: "fetch" }, options);
  assert.equal(request.severity, "aborted");
  assert.equal(classifyRow(row({ requests: [request] })).status, "PASS");
});

test("a 401 is expected for an anonymous visitor and a failure for a signed-in one", () => {
  const me = { url: "http://localhost:5173/api/auth/me", status: 401, method: "GET", resourceType: "fetch" };
  assert.equal(classifyRequest(me, { ...options, role: "anon", expectation: "any" }).severity, "expected");
  assert.equal(classifyRequest(me, options).severity, "data");
});

// ------------------------------------------------------------ summary and exit

test("the summary counts every status and marks a route PARTIAL when widths disagree", () => {
  const rows = [
    { route: "/a", status: "PASS" }, { route: "/a", status: "PASS" },
    { route: "/b", status: "PASS" }, { route: "/b", status: "DEFECT" },
    { route: "/c", status: "FAIL" }, { route: "/d", status: "BLOCKED" }, { route: "/e", status: "SKIPPED" }, { route: "/f", status: "EXPECTED" },
  ];
  const summary = summarise(rows);
  assert.deepEqual(summary.counts, { PASS: 3, EXPECTED: 1, DEFECT: 1, FAIL: 1, BLOCKED: 1, SKIPPED: 1, REDIRECT: 0 });
  assert.deepEqual(summary.routes, { "/a": "PASS", "/b": "PARTIAL", "/c": "FAIL", "/d": "BLOCKED", "/e": "SKIPPED", "/f": "EXPECTED" });
  assert.equal(Object.values(summary.counts).reduce((a, b) => a + b, 0), rows.length, "a row was left out of the counts");
});

test("verification mode exits non-zero on any failed, blocked or defective row", () => {
  const pass = [{ status: "PASS" }, { status: "EXPECTED" }];
  assert.equal(exitCode(pass, { verify: true }), 0);
  for (const status of ["FAIL", "BLOCKED", "DEFECT", "REDIRECT"]) assert.equal(exitCode([...pass, { status }], { verify: true }), 1, status);
  assert.equal(exitCode([...pass, { status: "SKIPPED" }], { verify: true }), 0, "a mode that does not apply is not a failure");
  assert.equal(exitCode([{ status: "FAIL" }], { verify: false }), 0, "exploring is not verifying");
});

test("a run that verified nothing does not exit clean", () => {
  assert.equal(exitCode([], { verify: true }), 1);
  assert.equal(exitCode([{ status: "SKIPPED" }, { status: "SKIPPED" }], { verify: true }), 1);
});

test("the matrix no longer swallows navigation errors or filters failed requests by provider name", () => {
  const matrix = source("tools/browser-qa/matrix.js");
  assert.ok(!/favicon\|google\|doubleclick/.test(matrix), "the provider-name filter is back");
  assert.ok(!/page\.goto\(BASE \+ targetPath[^\n]*\)\.catch\(\(\) => \{\}\)/.test(matrix), "the route navigation swallows its error again");
  assert.ok(!matrix.includes("demean-qa-text"), "the key nothing reads is back");
});
