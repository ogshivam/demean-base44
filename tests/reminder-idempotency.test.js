import test from "node:test";
import assert from "node:assert/strict";
import {
  DUPLICATE_ARCHIVE_REASON,
  buildRequestKey,
  createReminderOnce,
  detailsMatch,
  pickCanonical,
} from "../src/lib/server/reminder-creation.server.js";

/**
 * A fake Reminder store with the two behaviours measured on the platform:
 *  - a concurrent `upsert()` on one key creates a second row (no unique index);
 *  - a conditional `updateMany()` is per-document atomic (one `updated: 1`).
 */
function makeDb() {
  const rows = [];
  let seq = 0;
  let gate = null;

  const stamp = () => new Date(1_700_000_000_000 + ++seq).toISOString();
  const clone = (row) => ({ ...row });

  const matches = (row, query) =>
    Object.entries(query).every(([key, value]) => {
      if (value && typeof value === "object" && !Array.isArray(value)) {
        if ("$ne" in value) return row[key] !== value.$ne;
        if ("$lt" in value) return row[key] < value.$lt;
        throw new Error(`fake store does not support ${JSON.stringify(value)}`);
      }
      return row[key] === value;
    });

  const byCreated = (a, b) => String(a.created_date).localeCompare(String(b.created_date));

  return {
    rows,
    /** Make the next creates wait for each other to exercise the race. */
    race(count) {
      let waiting = [];
      gate = () => {
        if (!count) return Promise.resolve();
        return new Promise((resolve) => {
          waiting.push(resolve);
          if (waiting.length >= count) {
            const all = waiting;
            waiting = [];
            all.forEach((release) => release());
          }
        });
      };
    },
    Reminder: {
      async filter(query, options = {}) {
        let found = rows.filter((row) => matches(row, query)).sort(byCreated);
        if (options.limit) found = found.slice(0, options.limit);
        return { items: found.map(clone), has_more: false };
      },
      async create(record) {
        if (gate && record.creation_request_key) await gate();
        const row = { ...record, id: `row-${++seq}`, created_date: stamp() };
        rows.push(row);
        return clone(row);
      },
      async update(id, patch) {
        const row = rows.find((item) => item.id === id);
        if (!row) throw new Error("not found");
        Object.assign(row, patch);
        return clone(row);
      },
      async updateMany(query, update) {
        const found = rows.filter((row) => matches(row, query));
        found.forEach((row) => Object.assign(row, update.$set));
        return { success: true, updated: found.length, has_more: false };
      },
      async upsert(records, { key }) {
        const record = records[0];
        const existing = rows.find((row) => row[key] === record[key]);
        if (existing) {
          Object.assign(existing, record);
          return { created: 0, updated: 1, records: [clone(existing)] };
        }
        // Both callers look, both find nothing, both write: the duplicate the
        // platform was measured to produce.
        if (gate) await gate();
        const row = { ...record, id: `row-${++seq}`, created_date: stamp() };
        rows.push(row);
        return { created: 1, updated: 0, records: [clone(row)] };
      },
    },
  };
}

const payload = {
  title: "Take the tablets",
  note: "",
  time_of_day: "08:00",
  recurrence: "daily",
  weekday: 1,
  month_day: 0,
  interval_unit: "days",
  interval_count: 1,
  date: "",
  priority: "normal",
  requires_ack: true,
  active: true,
};

const record = {
  created_by_name: "Asha",
  last_delivered_on: "",
  last_acknowledged_on: "",
  last_acknowledged_at: "",
};

const access = (allowed = true) => ({
  space: { id: "space-1" },
  member: { full_name: "Asha" },
  can: (resource, action) => allowed && resource === "reminders" && action === "create",
});

const live = (db) => db.rows.filter((row) => row.archived !== true);

function counter() {
  const calls = [];
  const notice = async (reminder) => {
    calls.push(reminder.id);
  };
  notice.calls = calls;
  return notice;
}

const run = (db, overrides = {}) =>
  createReminderOnce({
    db,
    access: access(),
    userId: "user-1",
    payload,
    requestId: "6f1d1b2c-1111-4222-8333-944455556666",
    record,
    notice: counter(),
    ...overrides,
  });

test("two simultaneous submissions with one request id leave one live reminder", async () => {
  const db = makeDb();
  db.race(2);
  const notice = counter();

  const [first, second] = await Promise.all([run(db, { notice }), run(db, { notice })]);

  assert.equal(first.id, second.id, "both submissions resolve to the same reminder");
  assert.equal(live(db).length, 1, "exactly one reminder is live");
  assert.equal(db.rows.length, 2, "the losing write is kept as an archived duplicate");
  assert.equal(db.rows.filter((row) => row.archived === true)[0].archive_reason, DUPLICATE_ARCHIVE_REASON);
  assert.deepEqual(notice.calls, [first.id], "the notification is sent once");
});

test("racing different details cannot overwrite the winning reminder", async () => {
  const db = makeDb();
  db.race(2);
  const results = await Promise.allSettled([run(db), run(db, { payload: { ...payload, title: "Another reminder" } })]);
  assert.equal(results.filter((result) => result.status === "rejected" && result.reason.status === 409).length, 1);
  assert.equal(live(db).length, 1);
  assert.equal(live(db)[0].title, payload.title);
});

test("a retry after the response was lost returns the same reminder and tells no one twice", async () => {
  const db = makeDb();
  const first = await run(db);

  const retryNotice = counter();
  const second = await run(db, { notice: retryNotice });

  assert.equal(second.id, first.id);
  assert.equal(second.reused, true);
  assert.equal(db.rows.length, 1);
  assert.deepEqual(retryNotice.calls, [], "the reminder was already announced");
});

test("a retry after a reload is the same request, because the key is the request id", async () => {
  const db = makeDb();
  const before = await run(db);
  // A reload builds a fresh component but the same stored request id.
  const after = await run(db, { record: { ...record, created_by_name: "Asha" } });

  assert.equal(after.id, before.id);
  assert.equal(db.rows.length, 1);
});

test("reusing a request id for different details is refused", async () => {
  const db = makeDb();
  await run(db);

  await assert.rejects(
    () => run(db, { payload: { ...payload, title: "Call the clinic", time_of_day: "10:30" } }),
    (error) => error.status === 409,
  );
  assert.equal(db.rows.length, 1);
});

test("a user without reminder creation permission is refused and writes nothing", async () => {
  const db = makeDb();
  await assert.rejects(() => run(db, { access: access(false) }), (error) => error.status === 403);
  await assert.rejects(() => run(db, { access: { space: { id: "space-1" } } }), (error) => error.status === 403);
  assert.equal(db.rows.length, 0);
});

test("a create that lands but whose notification fails is completed by the next attempt", async () => {
  const db = makeDb();
  const failing = async () => {
    throw new Error("push service unavailable");
  };

  const first = await run(db, { notice: failing });
  assert.equal(db.rows.length, 1, "the reminder itself was created");
  assert.equal(first.settled, false);
  assert.equal(db.rows[0].creation_notice_error, "push service unavailable");

  const retryNotice = counter();
  const second = await run(db, { notice: retryNotice });
  assert.equal(second.id, first.id);
  assert.equal(db.rows.length, 1, "the retry did not create a second reminder");
  assert.deepEqual(retryNotice.calls, [first.id], "the notification was delivered on the retry");
});

test("an interrupted notice claim can be recovered", async () => {
  const db = makeDb();
  const first = await run(db);
  Object.assign(db.rows[0], { creation_settled: true, creation_notice_state: "sending", creation_notice_claim: "old", creation_settled_at: "2000-01-01T00:00:00.000Z" });
  const notice = counter();
  const result = await run(db, { notice });
  assert.equal(result.id, first.id);
  assert.deepEqual(notice.calls, [first.id]);
  assert.equal(db.rows[0].creation_notice_state, "sent");
});

test("without a request id each submission is its own reminder", async () => {
  const db = makeDb();
  await run(db, { requestId: undefined });
  await run(db, { requestId: undefined });
  assert.equal(live(db).length, 2, "idempotency depends on the client sending an id");
});

test("the request key is scoped to the care space and the person", () => {
  assert.equal(buildRequestKey("s1", "u1", "r1"), "s1:u1:r1");
  assert.notEqual(buildRequestKey("s1", "u1", "r1"), buildRequestKey("s2", "u1", "r1"));
  assert.notEqual(buildRequestKey("s1", "u1", "r1"), buildRequestKey("s1", "u2", "r1"));
  assert.equal(buildRequestKey("s1", "u1", undefined), null);
});

test("an archived duplicate never becomes the canonical reminder", () => {
  const rows = [
    { id: "a", archived: true, title: "duplicate" },
    { id: "b", title: "the real one" },
  ];
  assert.equal(pickCanonical(rows).id, "b");
  assert.equal(pickCanonical([]), null);
});

test("details are compared on the reminder's own fields only", () => {
  assert.equal(detailsMatch({ ...payload, id: "x", archived: false }, payload), true);
  assert.equal(detailsMatch({ ...payload, time_of_day: "09:00" }, payload), false);
  assert.equal(detailsMatch({ ...payload, note: undefined }, payload), true);
});