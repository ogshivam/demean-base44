// Unreviewed writing must not reach a reader by any route: not in a client
// bundle, not in the server-rendered HTML, not in the hydration payload, not in
// the sitemap, not in an API response. A 404 at the article's own URL proves
// only that one of those doors is shut.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../", import.meta.url).pathname;
const src = join(root, "src");
const drafts = join(root, "content/library/drafts");

const walk = (dir, match) => {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) out.push(...walk(path, match));
    else if (match.test(entry)) out.push(path);
  }
  return out;
};

/**
 * A phrase from each draft that appears nowhere else. If one of these turns up
 * in a build output, that draft was bundled.
 */
const DRAFT_PHRASES = [
  "It may feel like the conversation is going in circles",
  "A day can begin with something as small as a cup of tea",
  "Make the invisible work visible",
];

test("each phrase really is in exactly one draft, so the search means something", () => {
  const bodies = readdirSync(drafts).map((file) => readFileSync(join(drafts, file), "utf8"));
  assert.equal(bodies.length, 3);
  for (const phrase of DRAFT_PHRASES) {
    assert.equal(bodies.filter((body) => body.includes(phrase)).length, 1, phrase);
  }
});

test("nothing under src imports the draft directory or the test fixtures", () => {
  // The structural guarantee. A bundler cannot include what no module graph
  // reaches, so this is the check that holds even when nobody has run a build.
  const offenders = [];
  for (const file of walk(src, /\.(?:js|jsx)$/)) {
    const code = readFileSync(file, "utf8");
    for (const match of code.matchAll(/(?:import|from|require)\s*\(?\s*["']([^"']+)["']/g)) {
      const specifier = match[1];
      if (/content\/library|tests\/fixtures|\.\.\/\.\.\/content/.test(specifier)) {
        offenders.push(`${file.slice(root.length)} imports ${specifier}`);
      }
    }
  }
  assert.deepEqual(offenders, []);
});

test("no article text is committed anywhere under src", () => {
  // There is no committed snapshot at all now: the reader reads
  // `LibraryPublishedArticle`, so published text is not in the repository and
  // cannot be in a bundle. Nothing here should mention an article body.
  assert.ok(!existsSync(join(src, "lib/library/published.js")), "the committed snapshot is gone");
  for (const file of walk(src, /\.(?:js|jsx)$/)) {
    const code = readFileSync(file, "utf8");
    for (const phrase of DRAFT_PHRASES) {
      assert.ok(!code.includes(phrase), `${file.slice(root.length)} contains article text`);
    }
  }
});

test("no draft text is in the built client or server output", { skip: existsSync(join(root, "dist/client")) ? false : "run `npm run build` first" }, () => {
  for (const directory of ["dist/client", "dist/server"]) {
    const files = walk(join(root, directory), /\.(?:js|mjs|json|html|txt|css)$/);
    assert.ok(files.length > 0, `${directory} should not be empty`);
    for (const file of files) {
      const contents = readFileSync(file, "utf8");
      for (const phrase of DRAFT_PHRASES) {
        assert.ok(!contents.includes(phrase), `${file.slice(root.length)} contains draft text: "${phrase}"`);
      }
      assert.ok(!contents.includes("synthetic-demo-article-do-not-publish"), `${file.slice(root.length)} contains the test fixture`);
    }
  }
});
