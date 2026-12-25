// Shared pieces of the QA harness. Node only; never imported by the app.
const fs = require("node:fs");
const path = require("node:path");

const REPO = path.resolve(__dirname, "..", "..");
// Everything a run produces lands under qa/, which .gitignore excludes:
// profiles hold live sessions and screenshots can show care data.
const OUT = path.join(REPO, "qa");
const BASE = process.env.QA_BASE || "http://localhost:5173";

const VIEWPORTS = [
  [320, 568], [360, 800], [390, 844], [412, 915], [430, 932],
  [600, 960], [768, 1024], [820, 1180], [1024, 1366], [1180, 820],
  [1280, 720], [1366, 768], [1440, 900], [1920, 1080], [2560, 1440],
];
const CORE_WIDTHS = [390, 768, 1440];

// One debugging port per role, so several signed-in browsers stay open at once.
const ROLES = { owner: 9301, patient: 9302, caregiver: 9303, restricted: 9304, contributor: 9305, admin: 9306, multi: 9307, fresh: 9308 };

/** Every page route, from the files on disk. Layout files are flagged, API routes dropped. */
function discoverRoutes() {
  const root = path.join(REPO, "src", "routes");
  const out = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) { if (entry.name !== "api") walk(full); continue; }
      if (!entry.name.endsWith(".jsx")) continue;
      const rel = path.relative(root, full).replace(/\\/g, "/");
      if (rel === "__root.jsx") continue;
      const noExt = rel.replace(/\.jsx$/, "");
      const hasChildren = fs.existsSync(path.join(root, noExt)) && fs.statSync(path.join(root, noExt)).isDirectory();
      const segments = noExt.split("/").flatMap((part) => part.split(".")).filter((part) => !part.startsWith("_"));
      const isIndex = segments.at(-1) === "index";
      const route = "/" + segments.filter((part) => part !== "index").join("/");
      out.push({
        route,
        file: "src/routes/" + rel,
        layout: hasChildren || noExt === "_authed",
        dynamic: route.includes("$"),
        authed: rel.startsWith("_authed"),
        area: rel.startsWith("_authed/") ? segments[0] : rel.startsWith("_authed") ? "layout" : "public",
        index: isIndex,
      });
    }
  };
  walk(root);
  return out.sort((a, b) => a.route.localeCompare(b.route));
}

const arg = (name, fallback) => {
  const hit = process.argv.find((value) => value.startsWith(`--${name}=`));
  if (hit) return hit.slice(name.length + 3);
  return process.argv.includes(`--${name}`) ? true : fallback;
};

function loadPlaywright() {
  try { return require("playwright"); } catch {
    console.error("Playwright is not installed here. Run `npm install` inside tools/browser-qa first.");
    process.exit(2);
  }
}

module.exports = { REPO, OUT, BASE, VIEWPORTS, CORE_WIDTHS, ROLES, discoverRoutes, arg, loadPlaywright };
