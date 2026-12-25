// Finds user-visible English written straight into JSX instead of going
// through t(). Heuristic, so it prints candidates for a person to judge:
//   - text between tags:            >Some words<
//   - string props a reader meets:  placeholder= title= aria-label= label= description= alt=
//   - strings handed to toast / setError / fallbacks after ||
//
//   node literals.js            list everything
//   node literals.js --count    per-file counts only
//   node literals.js --json=out.json   full matches, for tooling
const fs = require("node:fs");
const path = require("node:path");
const { REPO, arg } = require("./lib");

const SKIP = [/src\/components\/ui\//, /routeTree\.gen/, /\.server\.js$/, /src\/lib\/fns\//, /src\/locales\//];
const files = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.jsx$/.test(entry.name) && !SKIP.some((rule) => rule.test(full))) files.push(full);
  }
})(path.join(REPO, "src"));

const wordy = (text) => /[A-Za-z]{3,}/.test(text) && /\s|[.?!…]$/.test(text.trim()) || /^[A-Z][a-z]{2,}$/.test(text.trim());
const patterns = [
  // Also text that opens with a digit ("1. Create…") or is all capitals
  // ("MORNING"): both were on the landing page and the first pattern missed them.
  { name: "text", regex: />\s*([A-Z0-9][^<>{}\n]*[A-Za-z]{3,}[^<>{}\n]*)\s*</g },
  // A paragraph of plain words wrapped over several lines between two tags.
  { name: "block", regex: />[ \t]*\n((?:[ \t]*[^<>{}\n]+\n)+)[ \t]*</g },
  // A word or two on its own line after an icon: `<Pencil />` newline `Edit`.
  { name: "after-icon", regex: /\/>[ \t]*\n[ \t]*([A-Z][A-Za-z’' .…-]{2,60}?)[ \t]*\n[ \t]*</g },
  { name: "text-line", regex: /^\s*([A-Z][A-Za-z’',.\- ]{12,}[a-z.,])\s*$/gm },
  { name: "prop", regex: /\b(?:placeholder|title|aria-label|label|description|alt|subtitle|heading|emptyLabel|busyLabel)=["']([^"'{}]*[A-Za-z]{3,}[^"'{}]*)["']/g },
  { name: "call", regex: /\b(?:toast(?:\.\w+)?|setError|setNote|setMessage)\(\s*["'`]([^"'`]{6,})["'`]/g },
  { name: "fallback", regex: /\|\|\s*["']([A-Z][^"']{3,})["']/g },
  { name: "ternary", regex: /[?:]\s*["']([A-Z][a-z]+ [^"']{4,})["']/g },
  { name: "object", regex: /\b(?:label|title|description|body|text|name|hint|helper|heading|caption|message)\s*:\s*["']([A-Z][^"']{2,})["']/g },
];

const found = [];
for (const file of files) {
  const source = fs.readFileSync(file, "utf8");
  // Comments are not copy.
  // Blanked to spaces of the same length, so every index still points at the
  // same character in the file on disk.
  const blank = (text) => text.replace(/[^\n]/g, " ");
  const code = source.replace(/\/\*[\s\S]*?\*\//g, blank).replace(/^\s*\/\/.*$/gm, blank);
  const seen = new Set();
  for (const { name, regex } of patterns) {
    for (const match of code.matchAll(regex)) {
      const text = name === "block" ? match[1].split("\n").map((part) => part.trim()).filter(Boolean).join(" ") : match[1].trim();
      if (name === "block" && !/^[A-Z“"]/.test(text)) continue;
      if (!wordy(text)) continue;
      if (/^(Demean|English|UTC|OK)$/.test(text) || /className|import |from "|=>|\bconst\b|\breturn\b|[{};=]/.test(text)) continue;
      if (name === "object" && /^(title)$/.test(match[0].split(":")[0].trim()) && /— Demean$|Demean$/.test(text)) continue;
      const line = code.slice(0, match.index).split("\n").length;
      const key = `${line}:${text}`;
      if (seen.has(key)) continue;
      seen.add(key);
      found.push({ file: path.relative(REPO, file), line, kind: name, text: text.slice(0, 90), full: text, match: match[0], index: match.index });
    }
  }
}

if (arg("json")) {
  fs.writeFileSync(String(arg("json")), JSON.stringify(found, null, 1));
} else if (arg("count")) {
  const per = {};
  for (const item of found) per[item.file] = (per[item.file] || 0) + 1;
  for (const [file, count] of Object.entries(per).sort((a, b) => b[1] - a[1])) console.log(String(count).padStart(4), file);
} else {
  for (const item of found) console.log(`${item.file}:${item.line} [${item.kind}] ${item.text}`);
}
console.log(`\n${found.length} candidate literal(s) in ${new Set(found.map((item) => item.file)).size} file(s)`);
