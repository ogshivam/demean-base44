// Opens a real Chrome window for one role and keeps it open, so a person can
// sign in once and every later run reuses that session over CDP.
//
//   node session.js --role=caregiver
//
// The harness never types a password. The profile directory holds the live
// session and is under qa/, which is gitignored.
const path = require("node:path");
const fs = require("node:fs");
const { OUT, BASE, ROLES, arg, loadPlaywright } = require("./lib");

(async () => {
  const role = arg("role", "caregiver");
  const port = ROLES[role];
  if (!port) { console.error(`Unknown role "${role}". One of: ${Object.keys(ROLES).join(", ")}`); process.exit(2); }
  const { chromium } = loadPlaywright();
  const profile = path.join(OUT, "profiles", role);
  fs.mkdirSync(profile, { recursive: true });
  const context = await chromium.launchPersistentContext(profile, {
    channel: "chrome",
    headless: false,
    viewport: null,
    args: [`--remote-debugging-port=${port}`, "--window-size=1280,900"],
  });
  const page = context.pages()[0] || (await context.newPage());
  await page.goto(BASE + "/login#qa-window-" + role).catch(() => {});
  console.log(`[${role}] Chrome open on port ${port}. Sign in in that window and leave it open.`);
  context.on("close", () => { console.log(`[${role}] window closed`); process.exit(0); });
  // Stays alive until the window is closed or the process is stopped.
  setInterval(() => {}, 1 << 30);
})();
