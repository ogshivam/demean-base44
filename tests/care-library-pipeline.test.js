// One complete synthetic cycle: import, review, publish, read, sitemap,
// unpublish — against an in-memory double, so the rules that decide whether
// unreviewed health writing reaches a reader are provable without spending a
// Base44 credit or touching a real app.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import {
  approveRevision,
  importArticles,
  publishArticle,
  publishDue,
  readPublished,
  saveArticle,
  toRecord,
  unpublishArticle,
} from "../src/lib/server/library.server.js";
import { contentHash } from "../src/lib/library/hash.js";
import { isPublishable } from "../src/lib/library/schema.js";
import fixture from "./fixtures/library/synthetic-demo-article.js";

/** The smallest thing that behaves like the entity client. */
function makeDb() {
  const tables = { LibraryArticle: [], LibraryRun: [], LibrarySettings: [] };
  let next = 1;
  const api = (name) => ({
    filter: async (query, arg) => {
      const limit = typeof arg === "number" ? arg : arg?.limit ?? 50;
      const rows = tables[name].filter((row) => Object.entries(query || {}).every(([key, value]) => row[key] === value));
      return { items: rows.slice(0, limit) };
    },
    create: async (data) => {
      const row = { id: `${name}-${next++}`, created_date: new Date().toISOString(), ...data };
      tables[name].push(row);
      return row;
    },
    update: async (id, data) => {
      const row = tables[name].find((entry) => entry.id === id);
      if (!row) throw new Error(`no ${name} ${id}`);
      Object.assign(row, data);
      return row;
    },
  });
  return { tables, LibraryArticle: api("LibraryArticle"), LibraryRun: api("LibraryRun"), LibrarySettings: api("LibrarySettings") };
}

const NOW = new Date("2027-06-01T09:00:00Z");
const today = "2027-06-01";
const actor = { id: "user-1", email: "admin@example.com" };
const reviewer = {
  reviewerName: "A named reviewer",
  reviewerCredential: "geriatrician",
  reviewerAffiliation: "A named hospital",
  reviewedOn: "2027-05-30",
};

/** The synthetic record, dated so it is publishable today. */
const manifestRow = () => ({
  slug: "synthetic-cycle-article",
  category: "understanding-dementia",
  title: "A synthetic article, for the import cycle test",
  description: "A synthetic record used to exercise import, review, publication and withdrawal. It is not health information.",
  author: "The Demean editorial team",
  body: fixture.body,
  publishedOn: "2027-05-20",
  sources: [
    { name: "The page carrying the evidence", url: "https://www.nhs.uk/conditions/confusion/", publisher: "NHS", retrievedOn: "2027-05-01" },
  ],
  claims: [{ claim: "A synthetic claim made for the test.", sourceUrl: "https://www.nhs.uk/conditions/confusion/" }],
});

test("import, review, publish, read, withdraw — the whole cycle", async () => {
  const db = makeDb();

  // --- import ------------------------------------------------------------
  const first = await importArticles(db, { idempotencyKey: "cycle-key-0001", records: [manifestRow()] }, { actor, now: NOW });
  assert.equal(first.replayed, false);
  assert.deepEqual(first.run.counts, { created: 1 });
  assert.equal(db.tables.LibraryArticle.length, 1);
  const imported = db.tables.LibraryArticle[0];
  assert.equal(imported.status, "draft", "an import never publishes, whatever the manifest says");
  assert.equal(imported.revision, 1);
  assert.equal(imported.import_key, "cycle-key-0001");

  // Nothing is readable yet, and re-running the same manifest changes nothing.
  assert.deepEqual(await readPublished(db, { today }), []);
  const replay = await importArticles(db, { idempotencyKey: "cycle-key-0001", records: [manifestRow()] }, { actor, now: NOW });
  assert.equal(replay.replayed, true);
  assert.equal(replay.run.id, first.run.id);
  assert.equal(db.tables.LibraryArticle.length, 1, "a repeat import creates no duplicate");
  assert.equal(db.tables.LibraryRun.length, 1);

  // A different key with identical content is still not a new revision.
  const second = await importArticles(db, { idempotencyKey: "cycle-key-0002", records: [manifestRow()] }, { actor, now: NOW });
  assert.deepEqual(second.run.counts, { unchanged: 1 });
  assert.equal(db.tables.LibraryArticle[0].revision, 1, "identical content does not bump the revision");

  // --- publishing before review is refused ---------------------------------
  await assert.rejects(() => publishArticle(db, { slug: "synthetic-cycle-article" }, { now: NOW }), /edited since it was approved|reviewing again/);

  // --- review --------------------------------------------------------------
  const approved = await approveRevision(db, { slug: "synthetic-cycle-article", reviewer }, { actor, now: NOW });
  assert.equal(approved.status, "approved");
  assert.equal(approved.approval.contentHash, approved.content_hash);
  assert.equal(approved.approval.approvedByEmail, "admin@example.com", "the approver comes from the session");
  assert.deepEqual(await readPublished(db, { today }), [], "approved is not published");

  // --- an edit invalidates the approval ------------------------------------
  const edited = await saveArticle(
    db,
    { slug: "synthetic-cycle-article", body: `${manifestRow().body}\n\nA paragraph added after the reviewer signed it off.` },
    { actorEmail: actor.email, now: NOW },
  );
  assert.equal(edited.changed, true);
  assert.equal(edited.article.revision, 2);
  assert.notEqual(edited.article.content_hash, edited.article.approval.contentHash);
  await assert.rejects(
    () => publishArticle(db, { slug: "synthetic-cycle-article" }, { now: NOW }),
    /reviewing again/,
    "an old approval must not authorize newly edited content",
  );

  // --- review again, then publish -------------------------------------------
  await approveRevision(db, { slug: "synthetic-cycle-article", reviewer }, { actor, now: NOW });
  const published = await publishArticle(db, { slug: "synthetic-cycle-article" }, { now: NOW });
  assert.equal(published.status, "published");
  assert.equal(published.published_hash, published.content_hash);
  assert.ok(published.published_snapshot, "a reader gets a frozen copy, not the working fields");

  const readable = await readPublished(db, { today });
  assert.equal(readable.length, 1);
  assert.equal(readable[0].slug, "synthetic-cycle-article");
  assert.equal(readable[0].status, "published");
  assert.ok(isPublishable(readable[0], { today }));

  // --- editing a published article does not change what a reader sees --------
  await saveArticle(db, { slug: "synthetic-cycle-article", title: "A title changed after publication" }, { actorEmail: actor.email, now: NOW });
  const afterEdit = await readPublished(db, { today });
  assert.equal(afterEdit[0].title, manifestRow().title, "the snapshot is what a reader reads");

  // --- withdraw --------------------------------------------------------------
  const withdrawn = await unpublishArticle(db, { slug: "synthetic-cycle-article", reason: "Synthetic test." }, { now: NOW });
  assert.equal(withdrawn.status, "unpublished");
  assert.equal(withdrawn.published_snapshot, null);
  assert.ok(withdrawn.body, "the work is kept; only the public copy is withdrawn");
  assert.ok(withdrawn.approval, "and so is the review history");
  assert.deepEqual(await readPublished(db, { today }), [], "the reader, the sitemap and the allowlist all stop at once");
});

test("a batch with one bad row imports nothing", async () => {
  const db = makeDb();
  const good = manifestRow();
  const bad = { ...manifestRow(), slug: "second-synthetic-article", description: "too short" };

  await assert.rejects(
    () => importArticles(db, { idempotencyKey: "partial-failure-key", records: [good, bad] }, { actor, now: NOW }),
    (error) => {
      assert.equal(error.status, 422);
      const payload = JSON.parse(error.message);
      assert.equal(payload.errors.length, 1);
      assert.equal(payload.errors[0].row, 2);
      assert.equal(payload.errors[0].slug, "second-synthetic-article");
      return true;
    },
  );
  assert.equal(db.tables.LibraryArticle.length, 0, "nothing at all was written");
  assert.equal(db.tables.LibraryRun.length, 0, "and no run was claimed");
});

test("a repeated slug inside one batch is refused rather than overwritten", async () => {
  const db = makeDb();
  await assert.rejects(
    () => importArticles(db, { idempotencyKey: "duplicate-slug-key", records: [manifestRow(), manifestRow()] }, { actor, now: NOW }),
    /already used by row 1/,
  );
  assert.equal(db.tables.LibraryArticle.length, 0);
});

test("a scheduled article is not published before its date", async () => {
  const db = makeDb();
  await importArticles(db, { idempotencyKey: "future-key-0001", records: [{ ...manifestRow(), publishedOn: "2027-08-01" }] }, { actor, now: NOW });
  await approveRevision(db, { slug: "synthetic-cycle-article", reviewer }, { actor, now: NOW });
  await assert.rejects(() => publishArticle(db, { slug: "synthetic-cycle-article" }, { now: NOW }), /scheduled for 2027-08-01/);
  const later = await publishArticle(db, { slug: "synthetic-cycle-article" }, { now: new Date("2027-08-01T06:00:00Z") });
  assert.equal(later.status, "published");
});

test("the scheduled pass does nothing until somebody switches it on", async () => {
  const db = makeDb();
  await importArticles(db, { idempotencyKey: "scheduled-key-0001", records: [manifestRow()] }, { actor, now: NOW });
  await approveRevision(db, { slug: "synthetic-cycle-article", reviewer }, { actor, now: NOW });

  const off = await publishDue(db, { now: NOW });
  assert.equal(off.skipped, "disabled");
  assert.equal(off.published, 0);
  assert.equal(db.tables.LibraryRun.filter((row) => row.kind === "publish").length, 0, "a disabled pass claims nothing");
  assert.deepEqual(await readPublished(db, { today }), []);

  await db.LibrarySettings.create({ scheduled_publishing_enabled: true, daily_publish_cap: 2 });
  const on = await publishDue(db, { now: NOW });
  assert.equal(on.published, 1);
  assert.equal((await readPublished(db, { today })).length, 1);

  // Running it again the same day is a no-op: one claim per day.
  const again = await publishDue(db, { now: NOW });
  assert.equal(again.skipped, "already-ran");
  assert.equal(again.published, 0);
  assert.equal(db.tables.LibraryRun.filter((row) => row.kind === "publish").length, 1);
});

test("the scheduled pass honours its daily cap and refuses stale approvals", async () => {
  const db = makeDb();
  await db.LibrarySettings.create({ scheduled_publishing_enabled: true, daily_publish_cap: 1 });
  for (const slug of ["synthetic-one", "synthetic-two"]) {
    await importArticles(db, { idempotencyKey: `cap-${slug}`, records: [{ ...manifestRow(), slug }] }, { actor, now: NOW });
    await approveRevision(db, { slug, reviewer }, { actor, now: NOW });
  }
  const capped = await publishDue(db, { now: NOW });
  assert.equal(capped.published, 1, "the cap is a cap");
  assert.equal(capped.run.counts.cap, 1);
  assert.equal(capped.run.counts.considered, 2);

  // An article edited after approval is refused by the pass, recorded, and not
  // retried inside it.
  const db2 = makeDb();
  await db2.LibrarySettings.create({ scheduled_publishing_enabled: true, daily_publish_cap: 5 });
  await importArticles(db2, { idempotencyKey: "stale-approval-key", records: [manifestRow()] }, { actor, now: NOW });
  await approveRevision(db2, { slug: "synthetic-cycle-article", reviewer }, { actor, now: NOW });
  await saveArticle(db2, { slug: "synthetic-cycle-article", title: "Edited after the review" }, { actorEmail: actor.email, now: NOW });
  const refused = await publishDue(db2, { now: NOW });
  assert.equal(refused.published, 0);
  assert.equal(refused.results[0].outcome, "refused");
  assert.match(refused.results[0].detail, /reviewing again/);
  assert.deepEqual(await readPublished(db2, { today }), []);
});

test("the reader endpoint cannot be made to return unpublished work", async () => {
  const db = makeDb();
  // Every non-published state, with a snapshot left behind on purpose: the
  // reader filters on status *and* on the snapshot validating, so a stale
  // snapshot on a withdrawn row is still not readable.
  for (const status of ["draft", "in_review", "approved", "unpublished"]) {
    await db.LibraryArticle.create({
      slug: `synthetic-${status}`,
      status,
      published_snapshot: { ...toRecord({ ...manifestRow(), status: "published", revision: 1, published_on: "2027-05-20" }), status: "published" },
    });
  }
  assert.deepEqual(await readPublished(db, { today }), []);
});

test("every endpoint checks for an administrator, without exception", () => {
  const source = readFileSync(new URL("../src/lib/fns/library.js", import.meta.url), "utf8");
  const blocks = source.split(/(?=export const \w+ = createServerFn)/).slice(1);
  assert.ok(blocks.length >= 8, `expected the library endpoints, found ${blocks.length}`);
  // There is no anonymous endpoint here. One was written and removed: every
  // function in this file reaches the entity client through `asServiceRole`,
  // which AGENTS.md forbids in a handler an anonymous caller reaches, and an
  // exemption in the guard test would have been the one change on this branch
  // that weakened a control. The reader reads the committed snapshot instead.
  assert.ok(!source.includes("listPublishedLibraryArticles"), "no anonymous service-role endpoint");
  for (const block of blocks) {
    const name = block.match(/export const (\w+)/)[1];
    assert.match(block, /requireUser/, name);
    assert.match(block, /requireAdmin\(context\.user\)/, name);
    // The administrator check comes before the data, not after it.
    assert.ok(block.indexOf("requireAdmin") < block.indexOf("entities(context)"), `${name} reads before it checks`);
  }
});

test("a caregiver, a patient and an anonymous visitor reach none of it", () => {
  // Two layers. The entity is closed to every client, signed in or not, so
  // there is no direct read to get wrong; and the functions that use the
  // service role require the platform administrator role, which a caregiver,
  // a patient and a care-space owner do not have.
  for (const entity of ["LibraryArticle", "LibraryRun", "LibrarySettings"]) {
    const definition = readFileSync(new URL(`../base44/entities/${entity}.jsonc`, import.meta.url), "utf8");
    const parsed = JSON.parse(definition.replace(/^\s*\/\/.*$/gm, ""));
    assert.deepEqual(parsed.rls, { read: false, create: false, update: false, delete: false }, entity);
    assert.ok(!("care_space_id" in parsed.properties), `${entity} must not be scoped to a care space`);
  }
  const route = readFileSync(new URL("../src/routes/api/library/publish-due.js", import.meta.url), "utf8");
  assert.match(route, /requireUserRoute/);
  assert.match(route, /context\.user\.role !== "admin"/);
});

test("no part of the pipeline spends an AI credit", () => {
  const files = ["../src/lib/fns/library.js", "../src/lib/server/library.server.js", "../src/routes/api/library/publish-due.js"];
  for (const file of files) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    for (const forbidden of ["gatewayModel", "@tanstack/ai", "integrations.Core", "InvokeLLM"]) {
      assert.ok(!source.includes(forbidden), `${file} must not call a model: ${forbidden}`);
    }
  }
});

test("the entity definitions parse and match the schema's vocabulary", async () => {
  const { CATEGORIES, REVIEWER_CREDENTIALS, STATUSES } = await import("../src/lib/library/schema.js");
  const definition = readFileSync(new URL("../base44/entities/LibraryArticle.jsonc", import.meta.url), "utf8");
  const parsed = JSON.parse(definition.replace(/^\s*\/\/.*$/gm, ""));
  assert.deepEqual(parsed.properties.status.enum, STATUSES);
  assert.deepEqual(parsed.properties.category.enum, CATEGORIES);
  assert.deepEqual(parsed.properties.approval.properties.reviewerCredential.enum, REVIEWER_CREDENTIALS);
  assert.deepEqual(parsed.required, ["slug", "status"]);
  // Every entity in the repository is accounted for by the data-coverage test;
  // this one only checks the library's three are syntactically sound.
  for (const name of ["LibraryRun", "LibrarySettings"]) {
    JSON.parse(readFileSync(new URL(`../base44/entities/${name}.jsonc`, import.meta.url), "utf8").replace(/^\s*\/\/.*$/gm, ""));
  }
  assert.ok(!readdirSync(new URL("../base44/workflows/", import.meta.url)).some((file) => /Library/i.test(file)), "no library workflow is activated");
});
