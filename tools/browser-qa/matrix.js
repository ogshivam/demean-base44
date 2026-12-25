// The viewport matrix: every route x every viewport, as one signed-in role
// or anonymously. Writes matrix.json (machine-readable), summary.md and
// screenshots under qa/evidence/<run>/.
//
//   node matrix.js --role=caregiver --area=caregiver            core widths
//   node matrix.js --role=caregiver --area=caregiver --full     all 15 viewports
//   node matrix.js --anon --area=public --full --verify         exit 1 on any failed check
//   node matrix.js --role=patient --area=patient --text=xlarge --appearance=app-high
//   node matrix.js --role=caregiver --area=caregiver --lang=hi --set-account-language
//
// Nothing here decides what a result means: classify.js does, and it is tested
// without a browser. This file only drives the page and records what it saw.
const fs = require("node:fs");
const path = require("node:path");
const { REPO, OUT, BASE, VIEWPORTS, CORE_WIDTHS, discoverRoutes, arg, loadPlaywright } = require("./lib");
const { attach, whoAmI } = require("./attach");
const probe = require("./probe");
const { PATIENT_DISPLAY_KEY, LANGUAGE_KEY, TEXT_SIZES, displayPreference, mediaFor } = require("./prefs");
const { expectedAccess, classifyRequest, classifyRow, summarise, exitCode } = require("./classify");
const { readinessFor } = require("./readiness");

const role = arg("anon") ? "anon" : arg("role", "caregiver");
const area = arg("area", null);
const only = arg("routes", null);
const full = Boolean(arg("full"));
const lang = arg("lang", null);
const textSize = arg("text", "standard");
// --contrast=more|forced is the old spelling of two of the four appearances.
const appearance = arg("appearance", { more: "system-more", forced: "forced" }[arg("contrast", "")] || "standard");
const reduced = Boolean(arg("reduced-motion"));
const verify = Boolean(arg("verify"));
const withDialogs = Boolean(arg("dialogs"));
const setAccountLanguage = Boolean(arg("set-account-language"));
const expectOverride = arg("expect", null);
const settleMs = Number(arg("settle", 10000));
const shots = arg("shots", "core");
const runName = arg("run", `${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}-${role}${area ? "-" + area : ""}${lang ? "-" + lang : ""}${textSize !== "standard" ? "-" + textSize : ""}${appearance !== "standard" ? "-" + appearance : ""}`);

const locale = (code) => JSON.parse(fs.readFileSync(path.join(REPO, `src/locales/${code}.json`), "utf8"));
const english = locale("en");
const localeKeys = Object.keys(english);
const target = lang && lang !== "en" ? locale(lang) : null;

// Hosts that serve this app's own data, besides the page's origin. Read from
// the same public setting the app reads; a failed call to one of them is the
// app failing, not a third party.
const appHosts = (process.env.QA_APP_HOSTS || "").split(",").filter(Boolean);
try {
  const env = fs.readFileSync(path.join(REPO, ".env.local"), "utf8");
  const url = env.match(/^VITE_BASE44_APP_BASE_URL=(.+)$/m)?.[1]?.trim();
  if (url) appHosts.push(new URL(url).host);
} catch { /* No local settings: only the page's own origin counts as the app. */ }

/** Replace $params with a real id found by following a link on the index page. */
async function resolveDynamic(page, route) {
  const parent = route.slice(0, route.indexOf("/$"));
  try { await page.goto(BASE + parent, { waitUntil: "load", timeout: 30000 }); } catch { return null; }
  await settle(page);
  return page.evaluate((prefix) => {
    const link = [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")).find((value) => value.startsWith(prefix + "/") && !/\/new$/.test(value) && value.split("/").length === prefix.split("/").length + 1);
    return link || null;
  }, parent).catch(() => null);
}

/** Waits for the app to stop loading, up to the limit. Never throws: a page that is still loading is a finding, reported by the probe. */
async function settle(page) {
  await page.waitForLoadState("networkidle", { timeout: Math.min(settleMs, 8000) }).catch(() => {});
  const deadline = Date.now() + settleMs;
  let last = null; let steady = 0;
  while (Date.now() < deadline) {
    const state = await page.evaluate(() => `${location.pathname}|${Boolean(document.querySelector("[data-loading-screen]"))}`).catch(() => null);
    steady = state === last ? steady + 1 : 0;
    last = state;
    if (state && state.endsWith("|false") && steady >= 2) break;
    await page.waitForTimeout(300);
  }
  await page.waitForTimeout(300);
}

/**
 * Which membership this window really has. Asked of the app, not assumed from
 * the name of the window: /onboarding sends every member to their own home.
 * No name or address is read or recorded.
 */
async function observeRole(page) {
  const bodies = [];
  const onResponse = async (response) => {
    if (response.request().method() !== "POST" || !response.url().startsWith(BASE)) return;
    try { bodies.push((await response.text()).slice(0, 20000)); } catch { /* Body gone with the navigation. */ }
  };
  page.on("response", onResponse);
  try { await page.goto(BASE + "/onboarding", { waitUntil: "load", timeout: 30000 }); } catch { /* Reported as unknown below. */ }
  await settle(page);
  page.off("response", onResponse);
  const landed = await page.evaluate(() => location.pathname).catch(() => "");
  let observed = null; let source = "landing page";
  for (const body of bodies) {
    const match = body.match(/"membership"[\s\S]{0,600}?"role"\s*:\s*"(owner|caregiver|patient|contributor)"/);
    if (match) { observed = match[1]; source = "bootstrap response"; }
  }
  if (!observed) observed = { "/patient/today": "patient", "/contribute": "contributor", "/caregiver/dashboard": "owner-or-caregiver", "/onboarding": "none" }[landed.replace(/\/$/, "")] || null;
  return { observed, source, landed };
}

/** Changes the account's own language through the app's own control, and returns how to put it back. */
async function switchAccountLanguage(page, wanted) {
  for (const route of ["/caregiver/settings", "/onboarding", "/patient/today"]) {
    try { await page.goto(BASE + route, { waitUntil: "load", timeout: 30000 }); } catch { continue; }
    await settle(page);
    const select = page.locator('select:has(option[value="hi"]):has(option[value="mr"])').first();
    if (!(await select.count())) continue;
    const original = await select.inputValue();
    if (original !== wanted) { await select.selectOption(wanted); await page.waitForTimeout(1500); }
    return { route, original, restore: async () => {
      if (original === wanted) return true;
      try {
        await page.goto(BASE + route, { waitUntil: "load", timeout: 30000 }); await settle(page);
        await page.locator('select:has(option[value="hi"]):has(option[value="mr"])').first().selectOption(original);
        await page.waitForTimeout(1500);
        return true;
      } catch { return false; }
    } };
  }
  return null;
}

/** Opens each dialog a page offers and measures it, then closes it. Opening a dialog changes nothing; nothing inside one is pressed. */
async function probeDialogs(page, width) {
  const results = [];
  const triggers = page.locator('[aria-haspopup="dialog"]:visible');
  const count = Math.min(await triggers.count().catch(() => 0), 4);
  for (let index = 0; index < count; index += 1) {
    const trigger = triggers.nth(index);
    const name = ((await trigger.innerText().catch(() => "")) || (await trigger.getAttribute("aria-label").catch(() => "")) || `dialog ${index + 1}`).trim().slice(0, 32);
    await trigger.click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(450);
    const opened = (await page.locator("[role=dialog]:visible, [role=alertdialog]:visible").count().catch(() => 0)) > 0;
    const defects = [];
    if (opened) {
      const inside = await page.evaluate(probe, { localeKeys, minTarget: width < 600 ? 44 : 24 }).catch(() => null);
      if (inside) {
        const own = (list) => (list || []).filter((line) => line.startsWith("[dialog]"));
        if (own(inside.lowContrast).length) defects.push(`low contrast ${own(inside.lowContrast).join("; ")}`);
        if (inside.overflow) defects.push(`overflow ${inside.overflow}px`);
        if (inside.rawKeys?.length) defects.push(`raw keys ${inside.rawKeys.join(", ")}`);
      }
    }
    await page.keyboard.press("Escape").catch(() => {});
    await page.waitForTimeout(250);
    results.push({ trigger: name, opened, defects });
  }
  return results;
}

(async () => {
  const dir = path.join(OUT, "evidence", runName);
  fs.mkdirSync(dir, { recursive: true });
  const preference = displayPreference({ textSize, appearance });

  let routes = discoverRoutes().filter((entry) => !entry.layout);
  if (only) {
    const wanted = String(only).split(",");
    routes = wanted.map((route) => routes.find((entry) => entry.route === route) || { route, file: "?", area: route.split("/")[1] || "public", authed: true, dynamic: route.includes("$") });
  } else if (area) {
    routes = routes.filter((entry) => entry.area === area || (area === "shared" && entry.authed && !["patient", "caregiver", "admin", "contribute"].includes(entry.area)));
  }
  const viewports = full ? VIEWPORTS : VIEWPORTS.filter(([width]) => CORE_WIDTHS.includes(width));
  const rows = [];
  const run = { run: runName, role, base: BASE, verify, requested: { lang, textSize, appearance, reducedMotion: reduced }, session: null, observedRole: null, accountLanguage: null, generatedAt: new Date().toISOString() };

  const finish = async (browser) => {
    const summary = summarise(rows);
    fs.writeFileSync(path.join(dir, "matrix.json"), JSON.stringify({ ...run, summary, rows }, null, 2));
    const head = `Rows: ${rows.length}. ${Object.entries(summary.counts).filter(([, count]) => count).map(([status, count]) => `${status} ${count}`).join(" · ") || "nothing ran"}`;
    const lines = [`# ${runName}`, "", `Role asked for: ${role}. Role observed: ${run.observedRole?.observed || "n/a"} (${run.observedRole?.source || "not checked"}).`,
      `Asked for: language ${lang || "device default"}, text ${textSize}, appearance ${appearance}.`, head,
      `Routes: ${Object.entries(summary.routeCounts).map(([status, count]) => `${status} ${count}`).join(" · ") || "none"}`, ""];
    const grouped = new Map();
    for (const row of rows.filter((item) => item.status !== "PASS")) {
      const key = `${row.route} — ${row.status} — ${row.reason}`;
      grouped.set(key, [...(grouped.get(key) || []), row.width]);
    }
    for (const [key, widths] of grouped) lines.push(`- ${key}  \n  widths: ${widths.filter(Boolean).join(", ") || "n/a"}`);
    fs.writeFileSync(path.join(dir, "summary.md"), lines.join("\n") + "\n");
    console.log(`\n${head}\nEvidence: qa/evidence/${runName}/`);
    await browser?.close().catch(() => {});
    const code = exitCode(rows, { verify });
    if (code) console.error("Verification failed: at least one required check did not pass, or nothing was verified.");
    process.exit(code);
  };
  const blockAll = (reason) => { for (const entry of routes) rows.push({ route: entry.route, file: entry.file, role, status: "BLOCKED", reason, categories: {}, findings: [] }); };

  let browser; let context; let page;
  if (role === "anon") {
    const { chromium } = loadPlaywright();
    browser = await chromium.launch({ channel: "chrome" });
    context = await browser.newContext();
    page = await context.newPage();
  } else {
    try { ({ browser, context, page } = await attach(role)); } catch (error) { blockAll(`no open window for "${role}": ${String(error.message).split("\n")[0]}`); return finish(null); }
    run.session = await whoAmI(page).catch(() => null);
    if (!run.session?.hasToken) { blockAll(`the "${role}" window is not signed in (it is on ${run.session?.path || "an unknown page"})`); return finish(browser); }
    run.observedRole = await observeRole(page);
  }
  await page.emulateMedia({ reducedMotion: reduced ? "reduce" : "no-preference", ...mediaFor(appearance) });

  // Preferences are written under the app's own keys (prefs.js), then checked
  // on every row: writing a value proves nothing about what the page shows.
  let before = null; let restoreLanguage = null;
  try {
    await page.goto(BASE + "/", { waitUntil: "domcontentloaded", timeout: 30000 });
    before = await page.evaluate(({ displayKey, languageKey }) => ({ display: localStorage.getItem(displayKey), language: localStorage.getItem(languageKey) }), { displayKey: PATIENT_DISPLAY_KEY, languageKey: LANGUAGE_KEY });
    await page.evaluate(({ displayKey, languageKey, preference, lang }) => {
      localStorage.setItem(displayKey, JSON.stringify(preference));
      if (lang) localStorage.setItem(languageKey, lang);
    }, { displayKey: PATIENT_DISPLAY_KEY, languageKey: LANGUAGE_KEY, preference, lang });
    if (lang && role !== "anon" && setAccountLanguage) {
      const changed = await switchAccountLanguage(page, lang);
      run.accountLanguage = changed ? { changedOn: changed.route, original: changed.original, requested: lang, restored: null } : { error: "no language control was found, so the account's own language was left alone" };
      restoreLanguage = changed?.restore || null;
    }
  } catch (error) { blockAll(`the app did not open at ${BASE}: ${String(error.message).split("\n")[0]}`); return finish(browser); }

  try {
    for (const entry of routes) {
      const expectation = expectOverride || expectedAccess(role, entry.route === "/onboarding" ? "onboarding" : entry.area);
      let targetPath = entry.route;
      if (entry.dynamic && expectation === "login") {
        // An anonymous visitor cannot find a record, and must not need one:
        // any id at all has to end at the sign-in page.
        targetPath = entry.route.replace(/\$[A-Za-z]+/g, "qa-no-such-record");
      } else if (entry.dynamic) {
        const resolved = await resolveDynamic(page, entry.route);
        if (!resolved) { rows.push({ route: entry.route, file: entry.file, role, status: "BLOCKED", reason: "no record to open: the index page linked to none", categories: {}, findings: [] }); console.log(`${entry.route}  BLOCKED`); continue; }
        targetPath = resolved;
      }
      const patientRoute = entry.route.startsWith("/patient/");
      for (const [width, height] of viewports) {
        await page.setViewportSize({ width, height });
        const consoleErrors = []; const pageErrors = []; const raw = [];
        const onConsole = (message) => { if (message.type() === "error") consoleErrors.push(message.text().slice(0, 200)); };
        const onPageError = (error) => pageErrors.push(String(error).slice(0, 200));
        const onResponse = (response) => { if (response.status() >= 400) raw.push({ url: response.url(), status: response.status(), method: response.request().method(), resourceType: response.request().resourceType() }); };
        const onFailed = (request) => raw.push({ url: request.url(), failure: request.failure()?.errorText || "failed", method: request.method(), resourceType: request.resourceType() });
        page.on("console", onConsole); page.on("pageerror", onPageError); page.on("response", onResponse); page.on("requestfailed", onFailed);

        const nav = { error: null, message: null, httpStatus: null };
        try {
          const response = await page.goto(BASE + targetPath, { waitUntil: "load", timeout: 30000 });
          nav.httpStatus = response ? response.status() : null;
        } catch (error) {
          nav.error = /Timeout/i.test(String(error)) ? "timeout" : "failed";
          nav.message = String(error.message || error).split("\n")[0].slice(0, 160);
        }
        if (!nav.error) await settle(page);
        let measured = null; let evaluateError = null;
        try { measured = await page.evaluate(probe, { localeKeys, minTarget: width < 600 ? 44 : 24, english: target ? english : null, target, ready: readinessFor(entry.route, entry.area) }); } catch (error) { evaluateError = String(error).slice(0, 160); }
        const onPage = measured && measured.path.replace(/\/$/, "") === targetPath.split("?")[0].replace(/\/$/, "");
        const dialogs = withDialogs && onPage ? await probeDialogs(page, width) : [];
        page.off("console", onConsole); page.off("pageerror", onPageError); page.off("response", onResponse); page.off("requestfailed", onFailed);

        const seen = new Set();
        const requests = raw.map((request) => classifyRequest(request, { base: BASE, appHosts, role, expectation })).filter((request) => !seen.has(request.label) && seen.add(request.label));
        const result = classifyRow({
          expected: targetPath, landed: measured?.path || null, expectation, patientRoute, nav, measured, evaluateError, consoleErrors, pageErrors, requests, dialogs,
          requested: { role, lang, textSize, appearance }, observedRole: run.observedRole?.observed || null,
        });

        let shot = null;
        if (shots === "all" || (shots === "core" && CORE_WIDTHS.includes(width)) || result.status === "DEFECT" || result.status === "FAIL") {
          shot = `${targetPath.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_/, "") || "home"}-${width}x${height}.png`;
          await page.screenshot({ path: path.join(dir, shot), fullPage: true }).catch(() => { shot = null; });
        }
        rows.push({
          route: entry.route, opened: targetPath, file: entry.file, role, width, height,
          status: result.status, reason: result.reason, categories: result.categories, findings: result.findings,
          expectation, landed: measured?.path || null, httpStatus: nav.httpStatus, h1: measured?.h1 || [],
          lang: lang || "default",
          language: { requested: lang || null, effective: measured?.lang || null, devanagariShare: measured?.devanagariShare ?? null, labels: measured?.sampleLabels || [], untranslated: measured?.untranslated || [], rawKeys: measured?.rawKeys || [] },
          display: { requested: { textSize, appearance, rootPx: (16 * TEXT_SIZES[textSize]) / 100 }, observed: measured?.display || null, patientRoute },
          contrastCovered: measured?.contrastCovered || null,
          dialogs, consoleErrors: consoleErrors.length,
          failedRequests: requests.filter((request) => request.severity !== "aborted").map((request) => `${request.severity}: ${request.label}`).slice(0, 8),
          screenshot: shot,
        });
        if (result.findings.some((finding) => finding.code === "LOGIN_REDIRECT")) break;
      }
      console.log(`${entry.route}  ${rows.filter((row) => row.route === entry.route).map((row) => `${row.width}:${row.status}`).join(" ")}`);
    }
  } finally {
    // Leave the window, and the account, as they were found.
    if (restoreLanguage) run.accountLanguage.restored = await restoreLanguage();
    if (before && role !== "anon") {
      await page.goto(BASE + "/", { waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => {});
      await page.evaluate(({ displayKey, languageKey, before }) => {
        for (const [key, value] of [[displayKey, before.display], [languageKey, before.language]]) {
          if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value);
        }
      }, { displayKey: PATIENT_DISPLAY_KEY, languageKey: LANGUAGE_KEY, before }).catch(() => {});
      await page.emulateMedia({ reducedMotion: "no-preference", contrast: "no-preference", forcedColors: "none" }).catch(() => {});
    }
  }
  if (run.accountLanguage && run.accountLanguage.restored === false) console.error(`The account's language was NOT restored. Set it back to "${run.accountLanguage.original}" by hand.`);
  return finish(browser);
})();
