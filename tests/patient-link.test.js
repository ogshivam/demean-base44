import test from "node:test";
import assert from "node:assert/strict";
import { patientUserId } from "../src/lib/server/patient.server.js";

/**
 * The live app on 9 December 2026: an active patient member, and
 * `CareSpace.patient_user_id` null. Every scheduled delivery reads that field
 * and skips the space, so reminders, the recovery sweep and the invitation to
 * talk all did nothing while the scheduler reported success.
 */
const fakeDb = (members, onUpdate = () => {}) => ({
  Member: {
    filter: async (where) => ({
      items: members.filter(
        (m) => m.care_space_id === where.care_space_id && m.role === where.role && m.status === where.status,
      ),
    }),
  },
  CareSpace: { update: async (id, patch) => onUpdate(id, patch) },
});

test("the field is used when it is set, without touching the members", async () => {
  const db = fakeDb([], () => assert.fail("nothing to backfill"));
  assert.equal(await patientUserId(db, { id: "s1", patient_user_id: "u1" }), "u1");
});

test("an active patient seat is used when the field is empty, and backfilled", async () => {
  let written = null;
  const db = fakeDb(
    [{ care_space_id: "s1", role: "patient", status: "active", user_id: "u9" }],
    (id, patch) => { written = [id, patch]; },
  );
  assert.equal(await patientUserId(db, { id: "s1", patient_user_id: null }), "u9");
  assert.deepEqual(written, ["s1", { patient_user_id: "u9" }], "the care space heals itself");
});

test("a seat in another care space is not this person", async () => {
  const db = fakeDb([{ care_space_id: "other", role: "patient", status: "active", user_id: "u9" }]);
  assert.equal(await patientUserId(db, { id: "s1", patient_user_id: "" }), "");
});

test("a pending seat has nobody signed in yet", async () => {
  const db = fakeDb([{ care_space_id: "s1", role: "patient", status: "pending", user_id: "" }]);
  assert.equal(await patientUserId(db, { id: "s1" }), "");
});

test("a caregiver is never treated as the person being cared for", async () => {
  const db = fakeDb([{ care_space_id: "s1", role: "caregiver", status: "active", user_id: "u2" }]);
  assert.equal(await patientUserId(db, { id: "s1" }), "");
});

test("two active patient seats are refused rather than guessed between", async () => {
  const db = fakeDb([
    { care_space_id: "s1", role: "patient", status: "active", user_id: "u1" },
    { care_space_id: "s1", role: "patient", status: "active", user_id: "u2" },
  ]);
  assert.equal(await patientUserId(db, { id: "s1" }), "");
});

test("a seat with no user id is not a person", async () => {
  const db = fakeDb([{ care_space_id: "s1", role: "patient", status: "active", user_id: "" }]);
  assert.equal(await patientUserId(db, { id: "s1" }), "");
});

test("a failed member read delivers nothing rather than throwing into the scheduler", async () => {
  const db = { Member: { filter: async () => { throw new Error("down"); } }, CareSpace: { update: async () => {} } };
  assert.equal(await patientUserId(db, { id: "s1" }), "");
});

test("a backfill that fails still delivers", async () => {
  const db = {
    Member: { filter: async () => ({ items: [{ care_space_id: "s1", role: "patient", status: "active", user_id: "u9" }] }) },
    CareSpace: { update: async () => { throw new Error("column missing"); } },
  };
  assert.equal(await patientUserId(db, { id: "s1" }), "u9", "the delivery matters, the backfill is a convenience");
});

test("no care space, nobody", async () => {
  assert.equal(await patientUserId(fakeDb([]), null), "");
});
