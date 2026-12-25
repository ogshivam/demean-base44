// The viewport matrix: every route x every viewport, as one signed-in role
// or anonymously. Writes matrix.json (machine-readable), summary.md and
// screenshots under qa/evidence/<run>/.
//
//   node matrix.js --role=caregiver --area=caregiver            core widths
//   node matrix.js --role=caregiver --area=caregiver --full     all 15 viewports
//   node matrix.js --anon --area=public --full
//   node matrix.js --role=patient --routes=/patient/today,/patient/companion --lang=hi --text=xl
//
// A login redirect is a FAIL, not a pass: the row records where the browser
// ended up and whether the screen showed its own content.
const fs = require("node:fs");
const path = require("node:path");
const { REPO, OUT, BASE, VIEWPORTS, CORE_WIDTHS, discoverRoutes, arg, loadPlaywright } = require("./lib");
const { attach } = require("./attach");
const probe = require("./probe");

const role = arg("anon") ? "anon" : arg("role", "caregiver");
const area = arg("area", null);
const only = arg("routes", null);
const full = Boolean(arg("full"));
const lang = arg("lang", null);
const textSize = arg("text", null);
const contrast = arg("contrast", null);
const reduced = Boolean(arg("reduced-motion"));
const runName = arg("run", `${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}-${role}${area ? "-" + area : ""}${lang ? "-" + lang : ""}${textSize ? "-" + textSize : ""}`);
const shots = arg("shots", "core");

const localeKeys = Object.keys(JSON.parse(fs.readFileSync(path.join(REPO, "src/locales/en.json"), "utf8")));

/** Replace $params with a real id found by following a link on the index page. */
async function resolveDynamic(page, route) {
  const parent = route.slice(0, route.indexOf("/$"));
  await page.goto(BASE + parent, { waitUntil: "networkidle" }).catch(() => {});
  await page.waitForTimeout(800);
  const href = await page.evaluate((prefix) => {
    const link = [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")).find((value) => value.startsWith(prefix + "/") && !/\/new$/.test(value) && value.split("/").length === prefix.split("/").length + 1);
    return link || null;
  }, parent);
  return href;
}

(async () => {
  const dir = path.join(OUT, "evidence", runName);
  fs.mkdirSync(dir, { recursive: true });

  let browser; let context; let page;
  if (role === "anon") {
    const { chromium } = loadPlaywright();
    browser = await chromium.launch({ channel: "chrome" });
    context = await browser.newContext();
    page = await context.newPage();
  } else {
    ({ browser, context, page } = await attach(role));
  }
  if (reduced) await page.emulateMedia({ reducedMotion: "reduce" });
  if (contrast) await page.emulateMedia({ forcedColors: contrast === "forced" ? "active" : "none", contrast: contrast === "more" ? "more" : "no-preference" }).catch(() => {});

  let routes = discoverRoutes().filter((entry) => !entry.layout);
  if (only) {
    const wanted = String(only).split(",");
    routes = wanted.map((route) => routes.find((entry) => entry.route === route) || { route, file: "?", area: "?", authed: true, dynamic: route.includes("$") });
  } else if (area) {
    routes = routes.filter((entry) => entry.area === area || (area === "shared" && entry.authed && !["patient", "caregiver", "admin", "contribute"].includes(entry.area)));
  }
  const viewports = full ? VIEWPORTS : VIEWPORTS.filter(([width]) => CORE_WIDTHS.includes(width));

  // Preferences live in localStorage under the app's own keys; set through the
  // page so the app reads them the way a person's choice would arrive.
  if (lang || textSize) {
    await page.goto(BASE + "/", { waitUntil: "domcontentloaded" }).catch(() => {});
    await page.evaluate(({ lang, textSize }) => {
      if (lang) window.localStorage.setItem("demean-language", lang);
      if (textSize) window.localStorage.setItem("demean-qa-text", textSize);
    }, { lang, textSize });
  }

  const rows = [];
  for (const entry of routes) {
    let target = entry.route;
    if (entry.dynamic) {
      const resolved = await resolveDynamic(page, entry.route);
      if (!resolved) { rows.push({ route: entry.route, file: entry.file, role, status: "BLOCKED", reason: "no record to open: the index page linked to none" }); continue; }
      target = resolved;
    }
    for (const [width, height] of viewports) {
      await page.setViewportSize({ width, height });
      const consoleErrors = [];
      const failed = [];
      const onConsole = (message) => { if (message.type() === "error") consoleErrors.push(message.text().slice(0, 200)); };
      const onPageError = (error) => consoleErrors.push("pageerror: " + String(error).slice(0, 200));
      const onResponse = (response) => { if (response.status() >= 400 && !/favicon|google|doubleclick|gtag/.test(response.url())) failed.push(`${response.status()} ${new URL(response.url()).pathname.slice(0, 70)}`); };
      page.on("console", onConsole); page.on("pageerror", onPageError); page.on("response", onResponse);
      await page.goto(BASE + target, { waitUntil: "networkidle", timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(900);
      let measured;
      try { measured = await page.evaluate(probe, { localeKeys, minTarget: width < 600 ? 44 : 24 }); } catch (error) { measured = { path: "?", evaluateError: String(error).slice(0, 120) }; }
      page.off("console", onConsole); page.off("pageerror", onPageError); page.off("response", onResponse);

      const landed = measured.path || "";
      const expected = target.split("?")[0];
      const redirectedToLogin = /^\/(login|register)/.test(landed) && !/^\/(login|register)/.test(expected);
      const redirectedElsewhere = !redirectedToLogin && landed.replace(/\/$/, "") !== expected.replace(/\/$/, "");
      const hydration = consoleErrors.filter((text) => /hydrat|Minified React error|did not match/i.test(text));
      const defects = [];
      if (measured.overflow) defects.push(`overflow ${measured.overflow}px: ${measured.offenders.join("; ") || "source inside a clipped ancestor"}`);
      if (measured.clipped?.length) defects.push(`clipped text: ${measured.clipped.join("; ")}`);
      if (measured.small?.length) defects.push(`small targets: ${measured.small.slice(0, 6).join("; ")}${measured.small.length > 6 ? ` (+${measured.small.length - 6})` : ""}`);
      if (measured.unnamed?.length) defects.push(`no accessible name: ${measured.unnamed.join("; ")}`);
      if (measured.hiddenByBar) defects.push(`under fixed bar: ${measured.hiddenByBar}`);
      if (measured.rawKeys?.length) defects.push(`raw translation keys: ${measured.rawKeys.join(", ")}`);
      if (measured.headingSkip) defects.push(`heading skip ${measured.headingSkip}`);
      if (measured.lowContrast?.length) defects.push(`low contrast: ${measured.lowContrast.join("; ")}`);
      if (measured.imagesWithoutAlt) defects.push(`${measured.imagesWithoutAlt} img without alt`);
      if (measured.brokenImages) defects.push(`${measured.brokenImages} broken image(s)`);
      if (hydration.length) defects.push(`hydration: ${hydration[0]}`);
      const pageErrors = consoleErrors.filter((text) => text.startsWith("pageerror"));
      if (pageErrors.length) defects.push(pageErrors[0]);

      let status = "PASS";
      let reason = "";
      if (measured.evaluateError) { status = "FAIL"; reason = measured.evaluateError; }
      else if (redirectedToLogin) { status = "FAIL"; reason = "redirected to login: no session, or the session was rejected"; }
      else if (redirectedElsewhere) { status = "REDIRECT"; reason = `landed on ${landed}`; }
      else if (measured.errorScreen) { status = "FAIL"; reason = `error screen: ${measured.errorScreen}`; }
      else if (measured.textLength < 40) { status = "FAIL"; reason = "page rendered almost nothing"; }
      else if (defects.length) { status = "DEFECT"; reason = defects.join(" | "); }

      let shot = null;
      if (shots === "all" || (shots === "core" && CORE_WIDTHS.includes(width)) || status === "DEFECT" || status === "FAIL") {
        shot = `${target.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_/, "") || "home"}-${width}x${height}.png`;
        await page.screenshot({ path: path.join(dir, shot), fullPage: true }).catch(() => { shot = null; });
      }
      rows.push({ route: entry.route, opened: target, file: entry.file, role, lang: lang || "default", width, height, status, reason, h1: measured.h1, landed, consoleErrors: consoleErrors.length, failedRequests: [...new Set(failed)].slice(0, 5), screenshot: shot });
      if (redirectedToLogin) break;
    }
    const last = rows.filter((row) => row.route === entry.route);
    console.log(`${entry.route}  ${last.map((row) => `${row.width}:${row.status}`).join(" ")}`);
  }

  fs.writeFileSync(path.join(dir, "matrix.json"), JSON.stringify({ run: runName, role, base: BASE, lang, textSize, generatedAt: new Date().toISOString(), rows }, null, 2));
  const count = (status) => rows.filter((row) => row.status === status).length;
  const lines = [`# ${runName}`, "", `Role: ${role}. Rows: ${rows.length}. PASS ${count("PASS")} · DEFECT ${count("DEFECT")} · FAIL ${count("FAIL")} · REDIRECT ${count("REDIRECT")} · BLOCKED ${count("BLOCKED")}`, ""];
  const grouped = new Map();
  for (const row of rows.filter((item) => item.status !== "PASS")) {
    const key = `${row.route} — ${row.status} — ${row.reason}`;
    grouped.set(key, [...(grouped.get(key) || []), row.width]);
  }
  for (const [key, widths] of grouped) lines.push(`- ${key}  \n  widths: ${widths.filter(Boolean).join(", ") || "n/a"}`);
  fs.writeFileSync(path.join(dir, "summary.md"), lines.join("\n") + "\n");
  console.log(`\n${lines[2]}\nEvidence: qa/evidence/${runName}/`);

  if (role === "anon") await browser.close(); else await browser.close().catch(() => {});
})();
