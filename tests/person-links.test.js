import test from "node:test";
import assert from "node:assert/strict";
import { sanitizePersonLinks, isConfirmedLink, confirmedLinks } from "../src/lib/person-links.js";

test("a plain named reference with no member never needs an account", () => {
  const links = sanitizePersonLinks([{ name: "Margaret" }]);
  assert.deepEqual(links, [{ name: "Margaret", member_id: "", confirmed: false }]);
});

test("a link to a member is unconfirmed until a caregiver says otherwise", () => {
  const links = sanitizePersonLinks([{ name: "Tom", member_id: "mem1", confirmed: true }]);
  assert.equal(links[0].confirmed, true);
  // confirmed is only honoured when a member_id is actually present
  const noMember = sanitizePersonLinks([{ name: "Tom", confirmed: true }]);
  assert.equal(noMember[0].confirmed, false);
});

test("duplicates by member_id collapse to one link", () => {
  const links = sanitizePersonLinks([
    { name: "Tom", member_id: "mem1", confirmed: true },
    { name: "Thomas", member_id: "mem1", confirmed: false },
  ]);
  assert.equal(links.length, 1);
});

test("a blank entry with neither a name nor a member is dropped", () => {
  assert.deepEqual(sanitizePersonLinks([{ name: "", member_id: "" }]), []);
});

test("isConfirmedLink requires both a member and a confirmed flag", () => {
  assert.equal(isConfirmedLink({ member_id: "m1", confirmed: true }), true);
  assert.equal(isConfirmedLink({ member_id: "m1", confirmed: false }), false);
  assert.equal(isConfirmedLink({ member_id: "", confirmed: true }), false);
  assert.equal(isConfirmedLink(null), false);
});

test("confirmedLinks filters to only the reviewed, member-backed links", () => {
  const links = [
    { name: "A", member_id: "m1", confirmed: true },
    { name: "B", member_id: "m2", confirmed: false },
    { name: "C", member_id: "", confirmed: false },
  ];
  assert.deepEqual(confirmedLinks(links).map((l) => l.name), ["A"]);
});

test("more than the cap is truncated, not silently kept in full", () => {
  const many = Array.from({ length: 30 }, (_, index) => ({ name: `P${index}`, member_id: `m${index}`, confirmed: true }));
  assert.ok(sanitizePersonLinks(many).length <= 20);
});
