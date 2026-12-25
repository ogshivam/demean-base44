// Turns what the browser observed into a result. Pure: no browser, no files,
// so tests/qa-harness.test.js can feed it every failure it must recognise.
//
// One row has five separate verdicts - navigation, functional, network,
// layout, accessibility - and an overall status derived from them:
//
//   FAIL      the page was not the page, or did not work
//   BLOCKED   a precondition was missing (no session, no record to open)
//   DEFECT    the right page, working, with a layout or accessibility finding
//   SKIPPED   the requested mode does not apply to this route
//   EXPECTED  a negative test that came out as it should (a refusal that is correct)
//   PASS      everything asked for was observed
const { checkDisplay, checkLanguage } = require("./prefs");

// Where the app's own guards send somebody who may not open an area
// (src/lib/area-access.js and the area layouts).
const ROLE_HOMES = ["/onboarding", "/patient/today", "/contribute", "/caregiver/dashboard"];
const isLogin = (pathname) => /^\/(login|register)(\/|$)/.test(pathname || "");
const trim = (pathname) => (pathname || "").replace(/\/+$/, "") || "/";

const MEMBER = ["owner", "caregiver", "restricted", "multi"];
/**
 * What a role should get when it opens an area: "allowed", "denied" (sent to
 * its own home), "login" (sent to sign in) or "any" (not asserted).
 */
function expectedAccess(role, area) {
  if (area === "public") return "any";
  if (role === "anon") return "login";
  if (area === "admin") return role === "admin" ? "allowed" : role === "owner" ? "any" : "denied";
  if (role === "admin") return "any";
  if (area === "onboarding") return role === "fresh" ? "allowed" : "denied";
  if (role === "fresh") return ["patient", "caregiver", "contribute"].includes(area) ? "denied" : "any";
  if (area === "caregiver") return MEMBER.includes(role) ? "allowed" : "denied";
  if (area === "patient") return MEMBER.includes(role) || role === "patient" ? "allowed" : "denied";
  if (area === "contribute") return role === "contributor" ? "allowed" : "denied";
  return "any";
}

/** The membership roles a harness role may truthfully turn out to be. */
const ROLE_MATCH = {
  owner: ["owner"],
  caregiver: ["caregiver"],
  restricted: ["caregiver"],
  patient: ["patient"],
  contributor: ["contributor"],
  fresh: ["none"],
};
/** Null when the observed role is acceptable, otherwise why it is not. */
function checkRole(requested, observed) {
  const allowed = ROLE_MATCH[requested];
  if (!allowed || !observed) return null;
  if (requested === "admin") return null;
  if (allowed.includes(observed)) return null;
  // The landing page cannot tell an owner from a caregiver; that is not a mismatch.
  if (observed === "owner-or-caregiver" && (allowed.includes("owner") || allowed.includes("caregiver"))) return null;
  return `this window is signed in as "${observed}", not "${requested}"`;
}

/**
 * One request that went wrong. `party` is who served it; `severity` is what it
 * means for the row:
 *   critical  a script, stylesheet or document of the app itself
 *   data      an API or server-function call of the app
 *   asset     an image, font or icon of the app
 *   expected  a refusal that is the correct answer for this row
 *   aborted   cancelled by the browser when the page moved on
 *   info      somebody else's request; recorded, never a failure of the page
 */
function classifyRequest(request, { base, appHosts = [], role = null, expectation = "allowed" } = {}) {
  let url;
  try { url = new URL(request.url); } catch { return { party: "unknown", severity: "info", label: String(request.url).slice(0, 80) }; }
  const firstParty = url.origin === new URL(base).origin || appHosts.some((host) => url.host === host || url.host.endsWith("." + host));
  const party = firstParty ? "first-party" : "third-party";
  const label = `${request.failure ? request.failure : request.status} ${request.method || "GET"} ${firstParty ? url.pathname.slice(0, 70) : url.host + url.pathname.slice(0, 40)}`;
  if (request.failure && /ERR_ABORTED|NS_BINDING_ABORTED|cancelled/i.test(request.failure)) return { party, severity: "aborted", label };
  if (!firstParty) return { party, severity: "info", label };
  const status = Number(request.status) || 0;
  if ((status === 401 || status === 403) && (role === "anon" || expectation === "login" || expectation === "denied")) return { party, severity: "expected", label };
  const type = request.resourceType || "other";
  if (type === "document" || type === "script" || type === "stylesheet") return { party, severity: "critical", label };
  if (type === "fetch" || type === "xhr" || type === "eventsource" || type === "websocket") return { party, severity: "data", label };
  return { party, severity: "asset", label };
}

const HYDRATION = /hydrat|did not match|Minified React error #(418|419|421|422|423|425)/i;

/**
 * input: {
 *   expected, landed, expectation, patientRoute,
 *   nav: { error: null | "timeout" | "failed", message, httpStatus },
 *   measured: probe output | null, evaluateError,
 *   consoleErrors: [], pageErrors: [], requests: [classifyRequest output],
 *   requested: { role, lang, textSize, appearance }, observedRole,
 * }
 */
function classifyRow(input) {
  const findings = [];
  const add = (category, code, severity, detail) => findings.push({ category, code, severity, detail });
  const { nav = {}, measured, requested = {}, expectation = "allowed" } = input;
  const expected = trim(String(input.expected || "").split("?")[0]);
  const landed = trim(input.landed);
  let evaluate = true;

  // --- navigation
  if (nav.error === "timeout") { add("navigation", "NAV_TIMEOUT", "fail", nav.message || "the page did not finish loading in time"); evaluate = false; }
  else if (nav.error) { add("navigation", "NAV_FAILURE", "fail", nav.message || "navigation failed"); evaluate = false; }
  else if (Number(nav.httpStatus) >= 400) { add("navigation", "HTTP_ERROR", "fail", `the document answered ${nav.httpStatus}`); evaluate = false; }
  else if (!input.landed) { add("navigation", "NAV_FAILURE", "fail", "the page reported no location"); evaluate = false; }
  else {
    const onLogin = isLogin(landed) && !isLogin(expected);
    const same = landed === expected;
    const denied = !same && ROLE_HOMES.includes(landed);
    if (expectation === "login") {
      if (onLogin) { add("navigation", "EXPECTED_LOGIN", "expected", "an anonymous visitor was sent to sign in"); evaluate = false; }
      else if (same) add("navigation", "ACCESS_NOT_DENIED", "fail", "a protected page opened without a session");
      else { add("navigation", "UNEXPECTED_REDIRECT", "fail", `landed on ${landed}`); evaluate = false; }
    } else if (expectation === "denied") {
      if (onLogin) { add("navigation", "LOGIN_REDIRECT", "fail", "redirected to login: no session, or the session was rejected"); evaluate = false; }
      else if (denied) { add("navigation", "EXPECTED_DENIAL", "expected", `refused and sent to ${landed}`); evaluate = false; }
      else if (same) add("navigation", "ACCESS_NOT_DENIED", "fail", `"${requested.role}" opened a page it should be refused`);
      else { add("navigation", "UNEXPECTED_REDIRECT", "fail", `landed on ${landed}`); evaluate = false; }
    } else if (onLogin) { add("navigation", "LOGIN_REDIRECT", "fail", "redirected to login: no session, or the session was rejected"); evaluate = false; }
    else if (!same && expectation === "allowed") {
      if (denied) add("navigation", "PERMISSION_DENIED", "fail", `refused and sent to ${landed}`);
      else add("navigation", "UNEXPECTED_REDIRECT", "fail", `landed on ${landed}`);
      evaluate = false;
    } else if (!same) { add("navigation", "REDIRECT", "info", `landed on ${landed}`); evaluate = false; }
  }

  // --- network: recorded for every row, whatever the page turned out to be
  for (const request of input.requests || []) {
    if (request.severity === "critical") add("network", "CRITICAL_REQUEST_FAILED", "fail", request.label);
    else if (request.severity === "data") add("network", "DATA_LOAD_FAILED", "fail", request.label);
    else if (request.severity === "asset") add("network", "ASSET_FAILED", "defect", request.label);
    else if (request.severity === "expected") add("network", "EXPECTED_REFUSAL", "expected", request.label);
    else if (request.severity === "info") add("network", "THIRD_PARTY_FAILED", "info", request.label);
  }

  const roleProblem = checkRole(requested.role, input.observedRole);
  if (roleProblem) add("functional", "INCORRECT_ROLE", "fail", roleProblem);

  if (evaluate) {
    if (input.evaluateError || !measured) add("functional", "PROBE_FAILED", "fail", input.evaluateError || "the page could not be measured");
    else {
      // --- functional
      if (measured.notFound) add("functional", "MISSING_PAGE", "fail", "the not-found screen was shown");
      if (measured.errorBoundary || measured.errorScreen) add("functional", "ERROR_SCREEN", "fail", measured.errorScreen || "the error boundary was shown");
      if (measured.loading) add("functional", "PERSISTENT_LOADING", "fail", `still loading after the wait: ${measured.loading}`);
      else if (measured.textLength < 40) add("functional", "EMPTY_RESPONSE", "fail", "the page rendered almost nothing");
      if (measured.ready?.missing?.length) add("functional", "MISSING_CONTENT", "fail", `expected on this page, not visible: ${measured.ready.missing.join(", ")}`);
      if (measured.ready?.primaryMissing?.length) add("functional", "MISSING_PRIMARY_ACTION", "fail", `primary action not visible: ${measured.ready.primaryMissing.join(", ")}`);
      for (const text of input.pageErrors || []) add("functional", HYDRATION.test(text) ? "HYDRATION_ERROR" : "RUNTIME_EXCEPTION", "fail", text);
      for (const text of (input.consoleErrors || []).filter((value) => HYDRATION.test(value))) add("functional", "HYDRATION_ERROR", "fail", text);

      const language = checkLanguage(requested.lang || null, measured);
      for (const text of language.mismatches) add("functional", "INCORRECT_LANGUAGE", "fail", text);
      if (measured.rawKeys?.length) add("functional", "RAW_TRANSLATION_KEY", "defect", measured.rawKeys.join(", "));
      if (!language.mismatches.length && measured.untranslated?.length) add("functional", "UNTRANSLATED", "defect", measured.untranslated.join("; "));

      const display = checkDisplay(requested, measured.display || {}, { patientRoute: Boolean(input.patientRoute) });
      if (!display.applicable) add("functional", "MODE_NOT_APPLICABLE", "skipped", "the patient's text size and contrast only exist on patient screens");
      for (const text of display.mismatches) add("functional", "INCORRECT_DISPLAY_MODE", "fail", text);

      // --- layout
      if (measured.overflow) add("layout", "OVERFLOW", "defect", `overflow ${measured.overflow}px: ${measured.offenders?.join("; ") || "source inside a clipped ancestor"}`);
      if (measured.clipped?.length) add("layout", "CLIPPED_TEXT", "defect", measured.clipped.join("; "));
      if (measured.hiddenByBar) add("layout", "UNDER_FIXED_BAR", "defect", measured.hiddenByBar);
      if (measured.brokenImages) add("layout", "BROKEN_IMAGE", "defect", `${measured.brokenImages} broken image(s)`);

      // --- accessibility
      if (measured.small?.length) add("accessibility", "SMALL_TARGET", "defect", `${measured.small.slice(0, 6).join("; ")}${measured.small.length > 6 ? ` (+${measured.small.length - 6})` : ""}`);
      if (measured.unnamed?.length) add("accessibility", "NO_ACCESSIBLE_NAME", "defect", measured.unnamed.join("; "));
      if (measured.headingSkip) add("accessibility", "HEADING_SKIP", "defect", measured.headingSkip);
      if (measured.lowContrast?.length) add("accessibility", "LOW_CONTRAST", "defect", measured.lowContrast.join("; "));
      if (measured.imagesWithoutAlt) add("accessibility", "IMAGE_WITHOUT_ALT", "defect", `${measured.imagesWithoutAlt} img without alt`);
      // WCAG 1.4.3 exempts inactive controls; recorded so a person can judge.
      if (measured.disabledContrast?.length) add("accessibility", "DISABLED_CONTRAST", "info", measured.disabledContrast.join("; "));
      for (const dialog of input.dialogs || []) {
        if (!dialog.opened) add("functional", "DIALOG_DID_NOT_OPEN", "defect", dialog.trigger);
        for (const text of dialog.defects || []) add("accessibility", "DIALOG", "defect", `${dialog.trigger}: ${text}`);
      }
    }
  }

  const verdict = (category) => {
    const own = findings.filter((finding) => finding.category === category);
    if (own.some((finding) => finding.severity === "fail")) return "FAIL";
    if (own.some((finding) => finding.severity === "defect")) return "DEFECT";
    if (own.some((finding) => finding.severity === "skipped")) return "SKIPPED";
    if (own.some((finding) => finding.severity === "expected")) return "EXPECTED";
    // A category nobody could evaluate is not a pass.
    if (!evaluate && category !== "navigation" && category !== "network") return "NOT_EVALUATED";
    return "PASS";
  };
  const categories = Object.fromEntries(["navigation", "functional", "network", "layout", "accessibility"].map((name) => [name, verdict(name)]));
  const has = (severity) => findings.some((finding) => finding.severity === severity);
  const status = has("fail") ? "FAIL" : has("defect") ? "DEFECT" : has("skipped") ? "SKIPPED" : categories.navigation === "EXPECTED" ? "EXPECTED" : categories.navigation === "PASS" && evaluate ? "PASS" : "REDIRECT";
  const worst = ["fail", "defect", "skipped", "expected", "info"].find(has);
  const reason = findings.filter((finding) => finding.severity === worst).map((finding) => `${finding.code}: ${finding.detail}`).join(" | ");
  return { status, reason: status === "PASS" ? "" : reason, categories, findings };
}

const STATUSES = ["PASS", "EXPECTED", "DEFECT", "FAIL", "BLOCKED", "SKIPPED", "REDIRECT"];

/** Counts by status, and one line per route: PARTIAL where widths disagree. */
function summarise(rows) {
  const counts = Object.fromEntries(STATUSES.map((status) => [status, rows.filter((row) => row.status === status).length]));
  const byRoute = new Map();
  for (const row of rows) byRoute.set(row.route, [...(byRoute.get(row.route) || []), row.status]);
  const routes = {};
  for (const [route, statuses] of byRoute) {
    const unique = [...new Set(statuses)];
    const good = (status) => status === "PASS" || status === "EXPECTED";
    routes[route] = unique.length === 1 ? unique[0] : statuses.some(good) && !statuses.every(good) ? "PARTIAL" : unique.every(good) ? "PASS" : ["FAIL", "BLOCKED", "DEFECT", "SKIPPED", "REDIRECT"].find((status) => unique.includes(status));
  }
  const routeCounts = {};
  for (const status of Object.values(routes)) routeCounts[status] = (routeCounts[status] || 0) + 1;
  return { rows: rows.length, counts, routes, routeCounts };
}

/**
 * Verification mode: non-zero when a required check failed, could not run, or
 * when nothing at all was actually verified. Outside it a run always exits 0,
 * so exploring a broken page does not look like a broken tool.
 */
function exitCode(rows, { verify = false } = {}) {
  if (!verify) return 0;
  if (!rows.some((row) => row.status === "PASS" || row.status === "EXPECTED")) return 1;
  return rows.some((row) => ["FAIL", "BLOCKED", "DEFECT", "REDIRECT"].includes(row.status)) ? 1 : 0;
}

module.exports = { ROLE_HOMES, STATUSES, expectedAccess, checkRole, classifyRequest, classifyRow, summarise, exitCode };
