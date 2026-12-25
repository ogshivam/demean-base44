// Keyboard-only pass: Tab through a page and check that every stop shows a
// focus indicator, is on screen, and is not hidden under a fixed bar.
//
//   node keyboard.js --anon --routes=/,/login
//   node keyboard.js --role=caregiver --routes=/caregiver/dashboard
const { BASE, arg, loadPlaywright } = require("./lib");
const { attach } = require("./attach");

(async () => {
  const routes = String(arg("routes", "/")).split(",");
  let browser; let page;
  if (arg("anon")) {
    const { chromium } = loadPlaywright();
    browser = await chromium.launch({ channel: "chrome" });
    page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  } else {
    ({ browser, page } = await attach(arg("role", "caregiver")));
    await page.setViewportSize({ width: 1280, height: 800 });
  }
  let problems = 0;
  for (const route of routes) {
    await page.goto(BASE + route, { waitUntil: "networkidle" }).catch(() => {});
    await page.waitForTimeout(600);
    const seen = [];
    const issues = [];
    for (let stop = 0; stop < 60; stop += 1) {
      await page.keyboard.press("Tab");
      const info = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return null;
        const style = getComputedStyle(el);
        const box = el.getBoundingClientRect();
        const ringed = (parseFloat(style.outlineWidth) > 0 && style.outlineStyle !== "none") || style.boxShadow !== "none";
        const covered = (() => {
          const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
          return top && !el.contains(top) && !top.contains(el) ? top.tagName.toLowerCase() : null;
        })();
        return {
          id: `${el.tagName.toLowerCase()}:${(el.innerText || el.getAttribute("aria-label") || el.name || el.type || "").trim().slice(0, 30)}`,
          ringed,
          onScreen: box.bottom > 0 && box.top < innerHeight && box.width > 0,
          covered,
        };
      });
      if (!info) break;
      if (seen.includes(info.id) && seen[0] === info.id) break;
      seen.push(info.id);
      if (!info.ringed) issues.push(`no visible focus: ${info.id}`);
      if (!info.onScreen) issues.push(`focused off screen: ${info.id}`);
      if (info.covered) issues.push(`focus covered by <${info.covered}>: ${info.id}`);
    }
    problems += issues.length;
    console.log(`${route}  ${seen.length} stops, first: ${seen[0] || "none"}  ${issues.length ? "\n  " + [...new Set(issues)].join("\n  ") : "OK"}`);
  }
  console.log(problems ? `\n${problems} keyboard issue(s)` : "\nKeyboard pass clean");
  await browser.close().catch(() => {});
})();
