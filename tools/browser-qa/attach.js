// Connects to a role's already-open Chrome window (see session.js).
const { ROLES, BASE, loadPlaywright } = require("./lib");

async function attach(role) {
  const { chromium } = loadPlaywright();
  const port = ROLES[role];
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`).catch(() => null);
  if (!browser) throw new Error(`No open window for "${role}". Start one: node session.js --role=${role}`);
  const context = browser.contexts()[0];
  const page = context.pages()[0] || (await context.newPage());
  return { browser, context, page };
}

/** Who the window is signed in as, or null. Reads the app, never a credential. */
async function whoAmI(page) {
  if (!page.url().startsWith(BASE)) await page.goto(BASE + "/", { waitUntil: "domcontentloaded" }).catch(() => {});
  return page.evaluate(() => {
    const token = window.localStorage.getItem("base44_access_token") || window.localStorage.getItem("token");
    return { hasToken: Boolean(token), path: location.pathname };
  });
}

module.exports = { attach, whoAmI };
