import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

// The invariant the whole app rests on. RLS is off on 35 of 36 entities and
// asServiceRole bypasses entity rules, so the tenant boundary lives entirely
// in these functions. A new one that reads a care-space record without
// resolving membership is a cross-tenant leak that compiles, lints, passes
// every other test, and looks correct on screen - the caller simply sees
// another family's records.
//
// Adding to the list below is a visible decision in a diff. That is the point.
const WITHOUT_SPACE_GUARD = new Map([
  ["getBootstrap", "resolves which spaces the caller belongs to; cannot require membership of a space it is discovering"],
  ["createCareSpace", "creates the first one, so there is no membership yet"],
  ["acceptInvitation", "authorised by the invitation token, not by membership"],
  ["switchCareSpace", "accepts a space only while the caller is an active member; the check is inline"],
  ["markNotificationRead", "scoped by notification.user_id === context.user.id; a notification belongs to a person"],
  ["removePushSubscription", "scoped by user_id: context.user.id in the filter; same reasoning"],
]);

const dir = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "src", "lib", "fns");

const functions = readdirSync(dir)
  .filter((name) => name.endsWith(".js"))
  .flatMap((name) => {
    const source = readFileSync(path.join(dir, name), "utf8");
    return source
      .split(/(?=export const \w+ = createServerFn)/)
      .slice(1)
      .map((body) => ({ file: name, name: body.match(/export const (\w+)/)[1], body }));
  });

test("there are server functions to check", () => {
  assert.ok(functions.length > 100, `expected the app's server functions, found ${functions.length}`);
});

// The Care Library's public reads. A library nobody can read without an
// account is not a library, so these three are anonymous on purpose — and
// unlike the endpoint that was removed from this branch earlier, they do not
// hold the service role. They read `LibraryPublishedArticle`, which contains
// only a whitelisted public projection and whose `rls.read` is open, through
// `context.getBase44()`: the row-level rule is what permits the read rather
// than a bypass of it, and `LibraryArticle` stays unreachable from them.
// A separate test asserts none of the three mentions `asServiceRole`.
const WITHOUT_AUTHENTICATION = new Map([
  ["getLibraryPage", "public Care Library hub; visitor client, published projection only"],
  ["getLibraryArticlePublic", "public Care Library article; same"],
  ["getLibrarySitemapEntries", "public Care Library sitemap; same"],
]);

test("every server function authenticates", () => {
  const offenders = functions
    .filter(({ name }) => !WITHOUT_AUTHENTICATION.has(name))
    .filter(({ body }) => !/requireUser/.test(body))
    .map(({ file, name }) => `${file}:${name}`);
  assert.deepEqual(offenders, [], "these run without establishing who is calling");
});

test("no anonymous server function holds the service role", () => {
  const offenders = functions
    .filter(({ name }) => WITHOUT_AUTHENTICATION.has(name))
    .filter(({ body }) => /asServiceRole/.test(body))
    .map(({ file, name }) => `${file}:${name}`);
  assert.deepEqual(offenders, [], "these bypass entity rules without establishing who is calling");
});

test("every server function that reaches the database resolves the care space", () => {
  const offenders = functions
    .filter(({ body }) => /asServiceRole/.test(body))
    .filter(({ name }) => !WITHOUT_SPACE_GUARD.has(name))
    .filter(({ body }) => !/require(Member|ActiveMember|Owner|Admin)/.test(body))
    .map(({ file, name }) => `${file}:${name}`);
  assert.deepEqual(offenders, [], "these bypass entity rules without resolving membership");
});

test("the exemptions are all still real functions", () => {
  // So a renamed or deleted function cannot leave a stale exemption behind,
  // quietly covering some future function that happens to take its name.
  const names = new Set(functions.map(({ name }) => name));
  const stale = [...WITHOUT_SPACE_GUARD.keys(), ...MAY_TAKE_A_SPACE_ID]
    .filter((name) => !names.has(name));
  assert.deepEqual(stale, [], "these exemptions no longer match a server function");
});

test("a function allowed a care space id verifies membership of it", () => {
  for (const name of MAY_TAKE_A_SPACE_ID) {
    const { body } = functions.find((fn) => fn.name === name);
    assert.match(body, /Member\.filter\(/, `${name} must look the membership up`);
    assert.match(body, /user_id: context\.user\.id/, `${name} must scope that lookup to the caller`);
    assert.match(body, /status: "active"/, `${name} must require an active membership`);
  }
});

// switchCareSpace takes one because choosing a care space is what it is for.
// It is listed here rather than exempted loosely: it looks the space up in
// Member scoped to the caller with status "active", refuses with 403 when there
// is no such row, and then uses member.care_space_id - the value from the
// verified row - for everything downstream, never data.care_space_id.
const MAY_TAKE_A_SPACE_ID = new Set(["switchCareSpace"]);

test("no server function trusts a care space id from the client", () => {
  // The care space is derived from the caller's membership, server-side. A
  // validator that accepts one is accepting the client's word for which
  // family's records to open.
  const offenders = functions
    .filter(({ name }) => !MAY_TAKE_A_SPACE_ID.has(name))
    .filter(({ body }) => {
      const validator = body.slice(0, body.indexOf(".handler"));
      return /care_space_id\s*:\s*z\./.test(validator);
    })
    .map(({ file, name }) => `${file}:${name}`);
  assert.deepEqual(offenders, [], "these take a care space id as input");
});
