import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const root = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "src");
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return entry.name.endsWith(".jsx") ? [full] : [];
  });

const files = walk(root)
  .filter((file) => !file.includes(`${path.sep}ui${path.sep}`))
  .map((file) => ({ file: path.relative(process.cwd(), file), source: readFileSync(file, "utf8") }));

const queries = files.filter(({ source }) => /useQuery\(/.test(source));

test("there are queries to check", () => {
  assert.ok(queries.length > 20, `expected the app's queries, found ${queries.length}`);
});

// Two files read a query without showing an error, on purpose.
//
//   index.jsx      the landing page looks up a signed-in visitor only to send
//                  them onward. If it fails they stay on the page they asked
//                  for, with Sign in still in front of them - the graceful
//                  outcome already, and an error box would be noise.
//   AuthContext    surfaces its failure as `authError` for the whole app
//                  rather than rendering anything itself.
const DELIBERATE = new Set(["src/routes/index.jsx", "src/lib/AuthContext.jsx"]);

test("every screen that loads data can say the load failed", () => {
  // A query with no error branch renders its empty state instead: "Nothing
  // here yet" when the truth is "we could not reach the server". On a dementia
  // companion that is worse than an error - it tells the reader their
  // memories are gone.
  //
  // Either name counts: `isError` for a boolean branch, `error` for the ones
  // that show the server's own message.
  const offenders = queries
    .filter(({ file }) => !DELIBERATE.has(file))
    .filter(({ source }) => !/\bisError\b/.test(source) && !/\berror\b/.test(source))
    .map(({ file }) => file);
  assert.deepEqual(offenders, [], "these load data with no error state");
});

test("the error branch comes before any early return that reads data", () => {
  // On a failed load `data` is undefined, so a `if (!data?.x) return null`
  // placed first makes the component vanish silently - no message, no retry.
  const offenders = [];
  for (const { file, source } of queries) {
    const guard = source.search(/if \(isError/);
    if (guard < 0) continue;
    const before = source.slice(0, guard);
    const shadowing = [...before.matchAll(/^[ \t]*if \([^\n]*\bdata[?.]*[^\n]*\) return [^\n]*;$/gm)];
    if (shadowing.length) offenders.push(`${file}: ${shadowing[0][0].trim()}`);
  }
  assert.deepEqual(offenders, [], "these return early on missing data before checking for an error");
});
